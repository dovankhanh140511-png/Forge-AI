import React, { useEffect, useState } from 'react';
import { Loader2, Lock, Send, Settings, X } from 'lucide-react';
import { useEcosystem } from '../context/EcosystemContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatFirestoreUserMessage } from '../lib/firebase';
import { CitationsBlock } from './CitationsBlock';

const ARTIFACT_LABELS: Record<string, string> = {
  document: 'Tài liệu nguồn',
  report: 'Báo cáo',
  slides: 'Bộ slide',
  quiz: 'Bộ câu hỏi & Flashcards',
  study_guide: 'Study Guide',
};

export const SendToNexusModal: React.FC = () => {
  const {
    user,
    signingIn,
    signInWithGoogle,
    sendModalPayload,
    closeSendModal,
    refreshConsent,
    confirmSendToNexus,
  } = useEcosystem();
  const { setActiveModule, notify } = useWorkspace();

  const [checkingConsent, setCheckingConsent] = useState(false);
  const [liveConsent, setLiveConsent] = useState<boolean | null>(null);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!sendModalPayload) {
      setLiveConsent(null);
      return;
    }
    setTitle(sendModalPayload.title);
    setSummary(sendModalPayload.summary);
    if (!user) {
      setLiveConsent(null);
      return;
    }
    let cancelled = false;
    setCheckingConsent(true);
    refreshConsent()
      .then((enabled) => {
        if (!cancelled) setLiveConsent(enabled);
      })
      .finally(() => {
        if (!cancelled) setCheckingConsent(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sendModalPayload, user, refreshConsent]);

  if (!sendModalPayload) return null;

  const handleGoSettings = () => {
    closeSendModal();
    setActiveModule('settings');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSending(true);
    try {
      const res = await confirmSendToNexus({
        ...sendModalPayload,
        title: title.trim(),
        summary: summary.trim(),
      });
      if (!res.sent) {
        setLiveConsent(false);
        notify('warning', 'Quyền gửi học liệu về NEXUS AI đang tắt. Vui lòng bật trong Settings.');
        return;
      }
      closeSendModal();
    } catch (err) {
      notify('error', formatFirestoreUserMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4 no-print"
      onClick={closeSendModal}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Gửi học liệu về NEXUS AI
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              FORGE AI → NEXUS AI · {ARTIFACT_LABELS[sendModalPayload.artifactType] ?? sendModalPayload.artifactType}
            </p>
          </div>
          <button
            onClick={closeSendModal}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!user ? (
            <div className="py-6 text-center space-y-4">
              <Lock className="w-7 h-7 mx-auto text-slate-400" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                  Cần đăng nhập Google để gửi gói tin
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  FORGE AI dùng chung danh tính hệ sinh thái với NEXUS AI thông qua Google Popup.
                </p>
              </div>
              <button
                onClick={() => void signInWithGoogle()}
                disabled={signingIn}
                className="px-4 py-2.5 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white inline-flex items-center gap-2 disabled:opacity-60"
              >
                {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                Đăng nhập bằng Google
              </button>
            </div>
          ) : checkingConsent ? (
            <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#4F7CFF]" />
              <span>Đang kiểm tra quyền đồng thuận forge_to_nexus...</span>
            </div>
          ) : liveConsent === false ? (
            <div className="py-5 space-y-4">
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-800 dark:text-amber-200 space-y-1.5">
                <div className="font-semibold">Quyền gửi học liệu đang tắt</div>
                <p className="text-xs leading-relaxed">
                  Để đảm bảo quyền riêng tư, FORGE AI chỉ tạo gói tin gửi về NEXUS AI khi quyền đồng thuận{' '}
                  <span className="font-mono">consents/forge_to_nexus</span> được bật.
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  onClick={closeSendModal}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10"
                >
                  Đóng
                </button>
                <button
                  onClick={handleGoSettings}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white inline-flex items-center gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Mở Settings để bật quyền
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSend} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Tiêu đề gói tin gửi đi
                </label>
                <input
                  required
                  maxLength={300}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Tóm tắt ngắn
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
                />
              </div>

              <CitationsBlock
                citations={sendModalPayload.citations}
                title="Trích dẫn gốc sẽ được giữ nguyên"
                compact
              />

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-white/[0.06] text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono">targetApp: "nexus"</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeSendModal}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={sending}
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                  >
                    {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Xác nhận gửi về NEXUS AI
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
