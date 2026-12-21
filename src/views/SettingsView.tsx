import React, { useMemo, useRef, useState } from 'react';
import { Download, Loader2, LogIn, LogOut, Moon, Sun, Trash2, Upload } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useEcosystem } from '../context/EcosystemContext';
import { estimateBytes } from '../lib/storage';
import { formatBytes } from '../lib/fileParser';
import { exportJsonFile } from '../lib/exporters';
import { ECOSYSTEM_PROJECT_ID } from '../lib/firebase';
import { WorkspaceBackup } from '../types/forge';

export const SettingsView: React.FC = () => {
  const {
    prefs,
    updatePrefs,
    projects,
    documents,
    presentations,
    reports,
    quizzes,
    contents,
    editorDrafts,
    versions,
    history,
    exportBackup,
    importBackup,
    resetWorkspace,
    notify,
  } = useWorkspace();
  const {
    user,
    signingIn,
    signInWithGoogle,
    signOutUser,
    consentEnabled,
    consentLoading,
    updateConsent,
  } = useEcosystem();

  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const storageBytes = useMemo(
    () =>
      estimateBytes({
        projects,
        documents,
        presentations,
        reports,
        quizzes,
        contents,
        editorDrafts,
        versions,
        history,
      }),
    [projects, documents, presentations, reports, quizzes, contents, editorDrafts, versions, history]
  );

  const handleExport = async () => {
    const backup = await exportBackup();
    exportJsonFile(`forge-ai-backup-${new Date().toISOString().slice(0, 10)}.json`, backup);
    notify('success', 'Đã tải xuống bản sao lưu toàn bộ workspace.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceBackup;
      await importBackup(parsed);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Tệp sao lưu không hợp lệ.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Tùy chỉnh trải nghiệm studio và quản lý dữ liệu lưu trữ cục bộ.
        </p>
      </div>

      {/* Appearance */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-4">
        <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
          Giao diện & Ngôn ngữ đầu ra mặc định
        </h2>

        <div className="flex items-center justify-between gap-4 py-2">
          <div>
            <div className="text-sm font-medium">Chế độ màu</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Dark Mode theo phong cách Creative Studio hoặc Light Mode sáng rõ.
            </div>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] shrink-0">
            <button
              onClick={() => updatePrefs({ theme: 'dark' })}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                prefs.theme === 'dark'
                  ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
            <button
              onClick={() => updatePrefs({ theme: 'light' })}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                prefs.theme === 'light'
                  ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-t border-slate-200/70 dark:border-white/[0.06]">
          <div>
            <div className="text-sm font-medium">Ngôn ngữ nội dung AI mặc định</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Áp dụng sẵn khi tạo slide, báo cáo, câu hỏi và bài viết.
            </div>
          </div>
          <select
            value={prefs.defaultLanguage}
            onChange={(e) => updatePrefs({ defaultLanguage: e.target.value as 'vi' | 'en' })}
            className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm shrink-0"
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-t border-slate-200/70 dark:border-white/[0.06]">
          <div>
            <div className="text-sm font-medium">Giọng văn mặc định</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Dùng làm giá trị gợi ý ban đầu trong Content Studio.
            </div>
          </div>
          <input
            value={prefs.defaultTone}
            onChange={(e) => updatePrefs({ defaultTone: e.target.value })}
            className="w-full sm:w-56 h-10 sm:h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm shrink-0"
          />
        </div>
      </section>

      {/* AI Ecosystem (NEXUS AI <-> FORGE AI) */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Hệ sinh thái AI (NEXUS AI ↔ FORGE AI)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Kết nối dự án dùng chung <span className="font-mono">{ECOSYSTEM_PROJECT_ID}</span> qua Google Popup. FORGE AI chỉ gửi học liệu về NEXUS AI khi bạn chủ động bấm gửi và bật quyền bên dưới.
          </p>
        </div>

        {/* Google Account */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-t border-slate-200/70 dark:border-white/[0.06]">
          <div className="min-w-0">
            <div className="text-sm font-medium">Tài khoản Google</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user ? `${user.displayName ?? 'Người dùng'} · ${user.email ?? ''}` : 'Chưa đăng nhập'}
            </div>
          </div>
          {user ? (
            <button
              onClick={() => void signOutUser()}
              className="h-9 px-3.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          ) : (
            <button
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="h-9 px-4 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white inline-flex items-center gap-1.5 self-start sm:self-auto disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {signingIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
              Đăng nhập Google
            </button>
          )}
        </div>

        {/* forge_to_nexus consent toggle */}
        <div className="flex items-center justify-between gap-4 py-2 border-t border-slate-200/70 dark:border-white/[0.06]">
          <div className="min-w-0">
            <div className="text-sm font-medium">Cho phép gửi học liệu về NEXUS AI</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Đồng bộ trực tiếp với <span className="font-mono">consents/forge_to_nexus</span>.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={consentEnabled}
            disabled={!user || consentLoading}
            onClick={() => void updateConsent(!consentEnabled)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-45 ${
              consentEnabled ? 'bg-[#2563EB] dark:bg-[#4F7CFF]' : 'bg-slate-300 dark:bg-white/20'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                consentEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* NEXUS AI URL for App Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-t border-slate-200/70 dark:border-white/[0.06]">
          <div>
            <div className="text-sm font-medium">Đường dẫn ứng dụng NEXUS AI</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Dùng cho nút chuyển ứng dụng (App Switcher) trên Header. Chỉ lưu trên trình duyệt này.
            </div>
          </div>
          <input
            type="url"
            value={prefs.nexusUrl}
            onChange={(e) => updatePrefs({ nexusUrl: e.target.value })}
            placeholder="https://..."
            className="w-full sm:w-64 h-10 sm:h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs font-mono shrink-0"
          />
        </div>
      </section>

      {/* Storage & Backup */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Lưu trữ cục bộ & Sao lưu
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Toàn bộ dữ liệu được lưu an toàn trong IndexedDB trên trình duyệt này. Bạn có thể xuất tệp JSON để sao lưu hoặc chuyển sang thiết bị khác.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          {[
            { label: 'Dung lượng ước tính', value: formatBytes(storageBytes) },
            { label: 'Tài liệu', value: String(documents.length) },
            { label: 'Slide & Báo cáo', value: String(presentations.length + reports.length) },
            { label: 'Phiên bản lưu', value: String(versions.length) },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200/70 dark:border-white/[0.06]"
            >
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
              <div className="mt-1 font-mono font-semibold tabular-nums">{item.value}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90"
          >
            <Download className="w-4 h-4" />
            Xuất sao lưu JSON
          </button>

          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          >
            <Upload className="w-4 h-4" />
            Khôi phục từ JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleImport} />

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  await resetWorkspace();
                  setConfirmClear(false);
                }}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-rose-600 text-white hover:bg-rose-700"
              >
                Xác nhận xóa tất cả
              </button>
              <button
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 rounded-lg text-sm text-slate-500 hover:underline"
              >
                Hủy
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmClear(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="w-4 h-4" />
              Xóa toàn bộ dữ liệu
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
