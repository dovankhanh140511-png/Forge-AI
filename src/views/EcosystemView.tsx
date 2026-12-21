import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  History,
  Inbox,
  Loader2,
  LogIn,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { useEcosystem } from '../context/EcosystemContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { ForgeDocument, ForgeOutputHint, ModuleId, SharedPacket } from '../types/forge';
import { uid } from '../lib/storage';
import { formatRelativeTime } from '../lib/fileParser';
import { CitationsBlock } from '../components/CitationsBlock';

const HINT_META: Record<ForgeOutputHint, { label: string; target: ModuleId; desc: string }> = {
  report: {
    label: 'Report Builder',
    target: 'reports',
    desc: 'Báo cáo cấu trúc kèm bảng & biểu đồ',
  },
  slides: {
    label: 'Slide Generator',
    target: 'slides',
    desc: 'Bộ thuyết trình 16:9 có thể biên tập',
  },
  quiz: {
    label: 'Quiz Maker',
    target: 'quizzes',
    desc: 'Đề trắc nghiệm, tự luận & flashcards',
  },
  study_guide: {
    label: 'Study Guide',
    target: 'reports',
    desc: 'Cẩm nang học tập & ôn tập trọng tâm',
  },
};

const AUDIT_LABELS: Record<string, string> = {
  packet_accepted: 'Đã chấp nhận',
  packet_rejected: 'Đã từ chối',
  packet_sent: 'Đã gửi NEXUS AI',
};

export const EcosystemView: React.FC = () => {
  const {
    user,
    authReady,
    signingIn,
    pendingPackets,
    packetsLoading,
    packetsError,
    auditLogs,
    auditLoading,
    refreshAuditLogs,
    consentEnabled,
    signInWithGoogle,
    acceptIncomingPacket,
    rejectIncomingPacket,
  } = useEcosystem();
  const { saveDocument, sendToModule, logHistory, setActiveModule, notify } = useWorkspace();

  const [busyPacketId, setBusyPacketId] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && user) {
      void refreshAuditLogs();
    }
  }, [authReady, user, refreshAuditLogs]);

  const handleAccept = async (packet: SharedPacket) => {
    setBusyPacketId(packet.id);
    try {
      await acceptIncomingPacket(packet);

      const hint: ForgeOutputHint = packet.forgeOutputHint ?? 'report';
      const now = Date.now();
      const bodyText = [packet.summary, packet.content].filter(Boolean).join('\n\n').trim() || packet.title;

      const docItem: ForgeDocument = {
        id: uid('doc'),
        projectId: null,
        name: `${packet.title}.md`,
        mimeType: 'text/markdown',
        size: new Blob([bodyText]).size,
        extractedText: bodyText,
        summary: packet.summary || bodyText.slice(0, 220).replace(/\s+/g, ' '),
        tags: ['NEXUS AI', hint],
        analyses: [],
        citations: packet.citations,
        sourcePacketId: packet.id,
        createdAt: now,
        updatedAt: now,
      };
      await saveDocument(docItem);
      await logHistory({
        module: 'ecosystem',
        title: packet.title,
        targetId: docItem.id,
        action: 'Nhận gói tin từ NEXUS AI',
        summary: `Gợi ý đầu ra: ${HINT_META[hint].label} · ${packet.citations.length} trích dẫn gốc.`,
      });

      notify('success', `Đã chấp nhận "${packet.title}" và chuyển sang ${HINT_META[hint].label}.`);
      sendToModule({
        target: HINT_META[hint].target,
        documentIds: [docItem.id],
        initialTitle: packet.title,
        initialText: bodyText,
        forgeOutputHint: hint,
        citations: packet.citations,
        sourcePacketId: packet.id,
      });
    } catch {
      // Error already surfaced via toast in EcosystemContext
    } finally {
      setBusyPacketId(null);
    }
  };

  const handleReject = async (packet: SharedPacket) => {
    setBusyPacketId(packet.id);
    try {
      await rejectIncomingPacket(packet);
    } finally {
      setBusyPacketId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto py-20 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#4F7CFF]" />
        <span>Đang kiểm tra trạng thái đăng nhập Google...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="p-8 rounded-2xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#2563EB]/10 dark:bg-[#4F7CFF]/15 text-[#2563EB] dark:text-[#7DA0FF] flex items-center justify-center mx-auto">
            <Inbox className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              Ecosystem — Hộp thư NEXUS AI ↔ FORGE AI
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-lg mx-auto">
              Đăng nhập bằng Google để nhận các gói tin học liệu gửi từ NEXUS AI kèm đầy đủ trích dẫn gốc, chuyển thẳng thành Báo cáo, Slide, Quiz hoặc Study Guide và kiểm soát quyền gửi ngược về hệ sinh thái.
            </p>
          </div>
          <div className="pt-1 flex flex-col items-center gap-3">
            <button
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="min-h-[44px] px-6 py-2.5 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90 inline-flex items-center gap-2 disabled:opacity-60"
            >
              {signingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              Đăng nhập bằng Google
            </button>
            <p className="text-[11px] text-slate-400">
              Dữ liệu dự án cục bộ trên FORGE AI vẫn hoạt động bình thường khi chưa đăng nhập.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
            Ecosystem Inbox
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {user.email} · {pendingPackets.length} gói tin đang chờ · Gửi về NEXUS AI:{' '}
            <button
              onClick={() => setActiveModule('settings')}
              className="underline underline-offset-2 text-[#2563EB] dark:text-[#7DA0FF]"
            >
              {consentEnabled ? 'Đang bật' : 'Đang tắt'}
            </button>
          </p>
        </div>

        <button
          onClick={() => setActiveModule('settings')}
          className="h-9 px-3.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <Settings className="w-3.5 h-3.5" />
          Quyền đồng thuận
        </button>
      </div>

      {/* Incoming pending packets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Gói tin chờ xử lý từ NEXUS AI
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {pendingPackets.length} / 50
          </span>
        </div>

        {packetsError && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-700 dark:text-rose-300">
            {packetsError}
          </div>
        )}

        {packetsLoading ? (
          <div className="p-10 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#4F7CFF]" />
            <span>Đang đồng bộ hộp thư gói tin...</span>
          </div>
        ) : pendingPackets.length === 0 ? (
          <div className="p-10 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] text-center space-y-2">
            <Inbox className="w-7 h-7 mx-auto text-slate-400" />
            <div className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              Không có gói tin nào đang chờ
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Khi NEXUS AI gửi gói tin học liệu với <span className="font-mono">targetApp: &quot;forge&quot;</span>, gói tin sẽ tự động xuất hiện tại đây để bạn duyệt.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingPackets.map((packet) => {
              const hint = packet.forgeOutputHint ?? 'report';
              const meta = HINT_META[hint];
              const isBusy = busyPacketId === packet.id;
              return (
                <article
                  key={packet.id}
                  className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-[#2563EB] dark:text-[#7DA0FF] font-medium">
                        {packet.sourceApp.toUpperCase()} → FORGE AI · Gợi ý: {meta.label}
                        {packet.createdAt ? ` · ${formatRelativeTime(packet.createdAt)}` : ''}
                      </div>
                      <h3 className="font-display text-base sm:text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9] break-words">
                        {packet.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{meta.desc}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => void handleReject(packet)}
                        disabled={isBusy}
                        className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/30 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" />
                        Từ chối
                      </button>
                      <button
                        onClick={() => void handleAccept(packet)}
                        disabled={isBusy}
                        className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90 inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>Chấp nhận &amp; mở {meta.label}</span>
                        <ArrowRight className="w-3.5 h-3.5 hidden sm:inline" />
                      </button>
                    </div>
                  </div>

                  {packet.summary && (
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {packet.summary}
                    </p>
                  )}

                  {packet.content && (
                    <pre className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200/70 dark:border-white/[0.06] text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap font-sans max-h-48 overflow-y-auto leading-relaxed">
                      {packet.content}
                    </pre>
                  )}

                  <CitationsBlock citations={packet.citations} compact />

                  <div className="text-[11px] text-slate-400 font-mono">
                    ID: {packet.id}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Audit Logs */}
      <section className="rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-white/[0.08]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            <History className="w-4 h-4 text-slate-400" />
            <span>Nhật ký trao đổi (audit_logs)</span>
          </div>
          <button
            onClick={() => void refreshAuditLogs()}
            disabled={auditLoading}
            className="text-xs text-slate-500 hover:text-[#2563EB] dark:hover:text-[#7DA0FF] inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            Chưa có bản ghi kiểm tra nào. Mọi thao tác chấp nhận, từ chối hoặc gửi học liệu sẽ được ghi lại tại đây.
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[#0F172A] dark:text-[#E2E8F0] font-medium">
                    {AUDIT_LABELS[log.action] ?? log.action} · {log.sourceApp.toUpperCase()} →{' '}
                    {log.targetApp.toUpperCase()}
                  </div>
                  {log.detail && (
                    <div className="text-slate-500 dark:text-slate-400 break-words">{log.detail}</div>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                  {log.createdAt ? formatRelativeTime(log.createdAt) : '—'}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
