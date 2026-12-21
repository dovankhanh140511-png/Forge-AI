import React from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

export const ToastStack: React.FC = () => {
  const { toasts, dismissToast } = useWorkspace();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 md:bottom-5 right-3 md:right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-1.5rem)] md:w-[calc(100vw-2.5rem)] no-print"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.kind === 'success'
            ? CheckCircle2
            : t.kind === 'error'
              ? AlertCircle
              : t.kind === 'warning'
                ? TriangleAlert
                : Info;
        const tone =
          t.kind === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : t.kind === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : t.kind === 'warning'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-blue-600 dark:text-blue-400';

        return (
          <div
            key={t.id}
            className="flex items-start gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#171C27] border border-slate-200 dark:border-white/10 shadow-lg text-sm text-[#0F172A] dark:text-[#F1F5F9]"
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${tone}`} />
            <p className="flex-1 leading-snug">{t.text}</p>
            <button
              onClick={() => dismissToast(t.id)}
              aria-label="Đóng thông báo"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
