import {
  DocumentTableData,
  QuizDifficulty,
  QuizQuestion,
  ReportSection,
  ReportType,
  SlideItem,
  SlideOutlineItem,
  ContentKind,
  Flashcard,
} from '../types/forge';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let payload: { error?: string; code?: string } & T;
  try {
    payload = await res.json();
  } catch {
    throw new Error(`Máy chủ trả về phản hồi không hợp lệ (HTTP ${res.status}).`);
  }
  if (!res.ok) {
    const err = new Error(payload?.error || `Lỗi kết nối AI (HTTP ${res.status}).`);
    (err as Error & { code?: string; status?: number }).code = payload?.code;
    (err as Error & { code?: string; status?: number }).status = res.status;
    throw err;
  }
  return payload;
}

export async function aiExtractDocument(params: {
  filename: string;
  mimeType: string;
  base64Data: string;
  language: 'vi' | 'en';
}): Promise<{ extractedText: string; summary: string; tags: string[] }> {
  return postJson('/api/ai/extract-document', params);
}

export async function aiDocumentTask(params: {
  task: 'summarize' | 'rewrite' | 'translate' | 'structure' | 'extract_data' | 'qa' | 'compare';
  documents: { name: string; content: string }[];
  instruction?: string;
  targetLanguage?: string;
}): Promise<{
  title: string;
  content: string;
  table?: DocumentTableData;
  citations: string[];
}> {
  return postJson('/api/ai/document-task', params);
}

export async function aiSlideOutline(params: {
  topic: string;
  sourceText?: string;
  slideCount: number;
  audience: string;
  style: string;
  purpose: string;
  language: 'vi' | 'en';
}): Promise<{ deckTitle: string; outline: SlideOutlineItem[] }> {
  return postJson('/api/ai/slide-outline', params);
}

export async function aiSlideDeck(params: {
  topic: string;
  deckTitle?: string;
  sourceText?: string;
  audience: string;
  style: string;
  purpose: string;
  language: 'vi' | 'en';
  outline: SlideOutlineItem[];
}): Promise<{ title: string; slides: Omit<SlideItem, 'id'>[] }> {
  return postJson('/api/ai/slide-deck', params);
}

export async function aiGenerateReport(params: {
  topic: string;
  reportType: ReportType;
  sourceText?: string;
  language: 'vi' | 'en';
  author?: string;
  sectionCount: number;
}): Promise<{
  title: string;
  subtitle: string;
  executiveSummary: string;
  sections: Omit<ReportSection, 'id'>[];
}> {
  return postJson('/api/ai/report', params);
}

export async function aiGenerateQuiz(params: {
  topic: string;
  sourceText?: string;
  difficulty: QuizDifficulty;
  multipleChoiceCount: number;
  essayCount: number;
  flashcardCount: number;
  language: 'vi' | 'en';
}): Promise<{
  title: string;
  questions: Omit<QuizQuestion, 'id'>[];
  flashcards: Omit<Flashcard, 'id'>[];
}> {
  return postJson('/api/ai/quiz', params);
}

export async function aiStreamContent(
  params: {
    kind: ContentKind;
    prompt: string;
    tone: string;
    language: 'vi' | 'en';
    sourceText?: string;
  },
  onDelta: (chunk: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch('/api/ai/content-stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });

  if (!res.ok) {
    let message = `Lỗi kết nối AI (HTTP ${res.status}).`;
    try {
      const json = await res.json();
      if (json?.error) message = json.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Trình duyệt không hỗ trợ streaming response.');

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() ?? '';
    for (const chunk of lines) {
      const line = chunk.trim();
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw) continue;
      const evt = JSON.parse(raw) as { delta?: string; done?: boolean; error?: string };
      if (evt.error) throw new Error(evt.error);
      if (evt.delta) {
        fullText += evt.delta;
        onDelta(evt.delta);
      }
    }
  }
  return fullText;
}

export async function aiEditorAction(params: {
  action:
    | 'rewrite'
    | 'shorten'
    | 'expand'
    | 'tone'
    | 'fix_grammar'
    | 'to_list'
    | 'to_table'
    | 'explain'
    | 'translate';
  selectedText: string;
  parameter?: string;
}): Promise<{ result: string }> {
  return postJson('/api/ai/editor-action', params);
}
