import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  AuditLogEntry,
  Citation,
  EcosystemApp,
  EcosystemConsent,
  ForgeDocument,
  ForgeOutputHint,
  PacketStatus,
  Presentation,
  QuizSet,
  ReportDoc,
  SendToNexusPayload,
  SharedPacket,
} from '../types/forge';

const MAX_TITLE_LEN = 300;
const MAX_SUMMARY_LEN = 2000;
const MAX_CONTENT_LEN = 250000;
const MAX_CITATIONS = 50;

export function sanitizeSafeHttpUrl(url?: string): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 1000);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function normalizeCitations(raw: unknown): Citation[] {
  if (!Array.isArray(raw)) return [];
  const out: Citation[] = [];
  for (const item of raw) {
    if (out.length >= MAX_CITATIONS) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 300) : '';
    const safeUrl = sanitizeSafeHttpUrl(typeof rec.url === 'string' ? rec.url : undefined);
    const locationRef =
      typeof rec.locationRef === 'string' ? rec.locationRef.trim().slice(0, 200) : undefined;
    if (!title && !safeUrl && !locationRef) continue;
    const citation: Citation = { title: title || safeUrl || 'Nguồn trích dẫn' };
    if (safeUrl) citation.url = safeUrl;
    if (locationRef) citation.locationRef = locationRef;
    out.push(citation);
  }
  return out;
}

export function collectCitations(
  direct: Citation[] | undefined,
  docs: ForgeDocument[],
  docIds: string[]
): Citation[] {
  const combined: Citation[] = [...(direct ?? [])];
  for (const d of docs) {
    if (docIds.includes(d.id) && d.citations?.length) {
      combined.push(...d.citations);
    }
  }
  const seen = new Set<string>();
  const deduped: Citation[] = [];
  for (const c of normalizeCitations(combined)) {
    const key = `${c.title}|${c.url ?? ''}|${c.locationRef ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(c);
  }
  return deduped;
}

export function formatCitationsForPrompt(citations: Citation[]): string {
  if (!citations.length) return '';
  const lines = citations.map((c, idx) => {
    const parts = [`[${idx + 1}] ${c.title}`];
    if (c.locationRef) parts.push(`(${c.locationRef})`);
    if (c.url) parts.push(`— ${c.url}`);
    return parts.join(' ');
  });
  return `\n\n=== NGUỒN TRÍCH DẪN GỐC CẦN BẢO TOÀN ===\n${lines.join('\n')}`;
}

export function formatCitationsMarkdown(citations: Citation[]): string {
  if (!citations.length) return '';
  const lines = citations.map((c, idx) => {
    const label = c.url ? `[${c.title}](${c.url})` : c.title;
    const loc = c.locationRef ? ` · \`${c.locationRef}\`` : '';
    return `${idx + 1}. ${label}${loc}`;
  });
  return `\n\n## Nguồn trích dẫn gốc\n\n${lines.join('\n')}`;
}

function toMillis(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isFinite(t) ? t : null;
  }
  if (val && typeof val === 'object' && 'seconds' in val && typeof (val as { seconds: unknown }).seconds === 'number') {
    return (val as { seconds: number }).seconds * 1000;
  }
  return null;
}

function parseHint(val: unknown): ForgeOutputHint | undefined {
  if (val === 'report' || val === 'slides' || val === 'quiz' || val === 'study_guide') {
    return val;
  }
  return undefined;
}

function parseApp(val: unknown): EcosystemApp {
  return val === 'forge' ? 'forge' : 'nexus';
}

function parseStatus(val: unknown): PacketStatus {
  if (val === 'accepted' || val === 'rejected' || val === 'pending') return val;
  return 'pending';
}

function extractTextField(data: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = data[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function extractContent(data: Record<string, unknown>): string {
  if (typeof data.content === 'string') return data.content;
  if (typeof data.body === 'string') return data.body;
  if (typeof data.text === 'string') return data.text;
  if (typeof data.payload === 'string') return data.payload;
  if (data.payload && typeof data.payload === 'object') {
    const p = data.payload as Record<string, unknown>;
    if (typeof p.content === 'string') return p.content;
    if (typeof p.markdown === 'string') return p.markdown;
    if (typeof p.text === 'string') return p.text;
    if (typeof p.summary === 'string') return p.summary;
    try {
      return JSON.stringify(p, null, 2);
    } catch {
      return '';
    }
  }
  return '';
}

function mapPacketDoc(id: string, raw: Record<string, unknown>): SharedPacket {
  const payloadObj = raw.payload && typeof raw.payload === 'object' ? (raw.payload as Record<string, unknown>) : null;
  const rawCitations = Array.isArray(raw.citations)
    ? raw.citations
    : Array.isArray(payloadObj?.citations)
      ? payloadObj?.citations
      : [];

  return {
    id,
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : '',
    sourceApp: parseApp(raw.sourceApp),
    targetApp: parseApp(raw.targetApp),
    status: parseStatus(raw.status),
    title:
      extractTextField(raw, ['title', 'subject', 'name']) ||
      (payloadObj ? extractTextField(payloadObj, ['title', 'topic']) : '') ||
      `Gói tin từ ${parseApp(raw.sourceApp).toUpperCase()}`,
    summary:
      extractTextField(raw, ['summary', 'description']) ||
      (payloadObj ? extractTextField(payloadObj, ['summary']) : '') ||
      undefined,
    content: extractContent(raw),
    forgeOutputHint: parseHint(raw.forgeOutputHint ?? payloadObj?.forgeOutputHint),
    artifactType: typeof raw.artifactType === 'string' ? raw.artifactType : undefined,
    citations: normalizeCitations(rawCitations),
    createdAt: toMillis(raw.createdAt),
  };
}

export function subscribePendingForgePackets(
  uid: string,
  onPackets: (packets: SharedPacket[]) => void,
  onError: (err: unknown) => void
): () => void {
  const path = `users/${uid}/shared_packets`;
  const q = query(
    collection(db, 'users', uid, 'shared_packets'),
    where('ownerId', '==', uid),
    where('targetApp', '==', 'forge'),
    where('status', '==', 'pending'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapPacketDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
      onPackets(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function loadRecentAuditLogs(uid: string): Promise<AuditLogEntry[]> {
  const path = `users/${uid}/audit_logs`;
  try {
    const q = query(collection(db, 'users', uid, 'audit_logs'), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const action =
          raw.action === 'packet_accepted' || raw.action === 'packet_rejected' || raw.action === 'packet_sent'
            ? raw.action
            : 'packet_accepted';
        return {
          id: d.id,
          ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : uid,
          action,
          packetId: typeof raw.packetId === 'string' ? raw.packetId : '',
          sourceApp: parseApp(raw.sourceApp),
          targetApp: parseApp(raw.targetApp),
          detail: typeof raw.detail === 'string' ? raw.detail : undefined,
          createdAt: toMillis(raw.createdAt),
        } satisfies AuditLogEntry;
      })
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function appendAuditLog(
  uid: string,
  entry: {
    action: AuditLogEntry['action'];
    packetId: string;
    sourceApp: EcosystemApp;
    targetApp: EcosystemApp;
    detail: string;
  }
): Promise<void> {
  const path = `users/${uid}/audit_logs`;
  try {
    await addDoc(collection(db, 'users', uid, 'audit_logs'), {
      ownerId: uid,
      action: entry.action,
      packetId: entry.packetId,
      sourceApp: entry.sourceApp,
      targetApp: entry.targetApp,
      detail: entry.detail.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function decideIncomingPacket(
  uid: string,
  packet: SharedPacket,
  decision: 'accepted' | 'rejected'
): Promise<void> {
  const packetPath = `users/${uid}/shared_packets/${packet.id}`;
  try {
    // STRICT REQUIREMENT: update ONLY the `status` field ("pending" -> "accepted" | "rejected")
    await updateDoc(doc(db, 'users', uid, 'shared_packets', packet.id), {
      status: decision,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, packetPath);
  }

  await appendAuditLog(uid, {
    action: decision === 'accepted' ? 'packet_accepted' : 'packet_rejected',
    packetId: packet.id,
    sourceApp: packet.sourceApp,
    targetApp: 'forge',
    detail:
      decision === 'accepted'
        ? `Đã chấp nhận gói tin "${packet.title}" (${packet.forgeOutputHint ?? 'document'}).`
        : `Đã từ chối gói tin "${packet.title}".`,
  });
}

export async function getForgeToNexusConsent(uid: string): Promise<EcosystemConsent> {
  const path = `users/${uid}/consents/forge_to_nexus`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'consents', 'forge_to_nexus'));
    if (!snap.exists()) {
      return { enabled: false, updatedAt: null };
    }
    const data = snap.data() as Record<string, unknown>;
    return {
      enabled: data.enabled === true,
      updatedAt: toMillis(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function setForgeToNexusConsent(uid: string, enabled: boolean): Promise<void> {
  const path = `users/${uid}/consents/forge_to_nexus`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'consents', 'forge_to_nexus'),
      {
        ownerId: uid,
        enabled: Boolean(enabled),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendLearningPacketToNexus(
  uid: string,
  payload: SendToNexusPayload
): Promise<{ sent: true; packetId: string } | { sent: false; reason: 'consent_disabled' }> {
  // Hard boundary: FORGE AI must NEVER send packets to athletix
  const maybeTarget = (payload as unknown as { targetApp?: string }).targetApp;
  if (maybeTarget && maybeTarget !== 'nexus') {
    throw new Error('FORGE AI chỉ được phép gửi học liệu về NEXUS AI.');
  }

  // Always check live consent state directly from Firestore before sending
  const consent = await getForgeToNexusConsent(uid);
  if (!consent.enabled) {
    return { sent: false, reason: 'consent_disabled' };
  }

  const title = payload.title.trim().slice(0, MAX_TITLE_LEN) || 'Học liệu từ FORGE AI';
  const summary = payload.summary.trim().slice(0, MAX_SUMMARY_LEN);
  const content = payload.content.trim().slice(0, MAX_CONTENT_LEN);
  const citations = normalizeCitations(payload.citations);

  const path = `users/${uid}/shared_packets`;
  let createdId = '';
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'shared_packets'), {
      ownerId: uid,
      sourceApp: 'forge',
      targetApp: 'nexus',
      status: 'pending',
      title,
      summary,
      content,
      artifactType: payload.artifactType,
      citations,
      createdAt: serverTimestamp(),
    });
    createdId = ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await appendAuditLog(uid, {
    action: 'packet_sent',
    packetId: createdId,
    sourceApp: 'forge',
    targetApp: 'nexus',
    detail: `Đã gửi học liệu "${title}" (${payload.artifactType}) về NEXUS AI kèm ${citations.length} trích dẫn.`,
  });

  return { sent: true, packetId: createdId };
}

export function buildReportMarkdownPayload(report: ReportDoc): SendToNexusPayload {
  const sectionsMd = report.sections
    .map((s, i) => `## ${i + 1}. ${s.heading}\n\n${s.content}`)
    .join('\n\n');
  const content = `# ${report.title}\n*${report.subtitle}*\n\n## Tóm tắt\n\n${report.executiveSummary}\n\n${sectionsMd}`;
  return {
    title: report.title,
    summary: report.executiveSummary.slice(0, 600),
    content,
    artifactType: report.reportType === 'study_guide' ? 'study_guide' : 'report',
    citations: report.citations ?? [],
  };
}

export function buildPresentationPayload(pres: Presentation): SendToNexusPayload {
  const slidesMd = pres.slides
    .map((s, i) => {
      const bullets = s.bullets.map((b) => `- ${b}`).join('\n');
      const notes = s.speakerNotes ? `\n\n> Ghi chú: ${s.speakerNotes}` : '';
      return `## Slide ${i + 1}: ${s.title}\n${s.subtitle ? `*${s.subtitle}*\n` : ''}\n${bullets}${notes}`;
    })
    .join('\n\n');
  return {
    title: pres.title,
    summary: `Bộ thuyết trình gồm ${pres.slides.length} slide về chủ đề "${pres.topic}".`,
    content: `# ${pres.title}\n\n${slidesMd}`,
    artifactType: 'slides',
    citations: pres.citations ?? [],
  };
}

export function buildQuizPayload(quiz: QuizSet): SendToNexusPayload {
  const qMd = quiz.questions
    .map((q, i) => {
      const opts = q.options?.map((o, oi) => `- ${String.fromCharCode(65 + oi)}. ${o}`).join('\n') ?? '';
      return `### Câu ${i + 1}: ${q.prompt}\n${opts}\n\n**Đáp án:** ${q.correctAnswer}\n**Giải thích:** ${q.explanation}`;
    })
    .join('\n\n');
  const fcMd = quiz.flashcards.length
    ? `\n\n## Flashcards\n${quiz.flashcards.map((f, i) => `- **Thẻ ${i + 1}:** ${f.front} → ${f.back}`).join('\n')}`
    : '';
  return {
    title: quiz.title,
    summary: `Bộ ôn tập gồm ${quiz.questions.length} câu hỏi và ${quiz.flashcards.length} flashcards (${quiz.difficulty}).`,
    content: `# ${quiz.title}\n\n${qMd}${fcMd}`,
    artifactType: 'quiz',
    citations: quiz.citations ?? [],
  };
}

export function buildDocumentPayload(docItem: ForgeDocument): SendToNexusPayload {
  const latestAnalysis = docItem.analyses[0];
  const body = latestAnalysis
    ? `## ${latestAnalysis.title}\n\n${latestAnalysis.content}\n\n---\n\n## Nội dung gốc\n\n${docItem.extractedText}`
    : docItem.extractedText;
  return {
    title: docItem.name.replace(/\.[^.]+$/, ''),
    summary: docItem.summary || docItem.extractedText.slice(0, 400),
    content: body,
    artifactType: 'document',
    citations: docItem.citations ?? [],
  };
}
