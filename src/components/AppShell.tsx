import React, { useState } from 'react';
import {
  FileText,
  FolderKanban,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Moon,
  PenLine,
  Presentation,
  ScrollText,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModuleId } from '../types/forge';

interface NavGroup {
  label: string;
  items: Array<{
    id: ModuleId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Tổng quan',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Không gian sáng tạo',
    items: [
      { id: 'documents', label: 'Document Studio', icon: FileText },
      { id: 'slides', label: 'Slide Generator', icon: Presentation },
      { id: 'reports', label: 'Report Builder', icon: ScrollText },
      { id: 'quizzes', label: 'Quiz Maker', icon: GraduationCap },
      { id: 'content', label: 'Content Studio', icon: Sparkles },
      { id: 'editor', label: 'AI Editor', icon: PenLine },
    ],
  },
  {
    label: 'Thư viện & hệ thống',
    items: [
      { id: 'projects', label: 'My Projects', icon: FolderKanban },
      { id: 'files', label: 'File Manager', icon: FolderOpen },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const MODULE_TITLES: Record<ModuleId, { name: string; subtitle: string }> = {
  dashboard: { name: 'Dashboard', subtitle: 'Không gian làm việc & tiến độ tạo sản phẩm số' },
  documents: { name: 'Document Studio', subtitle: 'Phân tích, trích xuất, hỏi đáp & so sánh tài liệu nguồn' },
  slides: { name: 'Slide Generator', subtitle: 'Tạo, biên tập & xuất bài thuyết trình PPTX, HTML 16:9, PDF' },
  reports: { name: 'Report Builder', subtitle: 'Xây dựng báo cáo cấu trúc kèm bảng, biểu đồ & xuất DOCX' },
  quizzes: { name: 'Quiz Maker', subtitle: 'Đề trắc nghiệm, tự luận, flashcards & chấm điểm tương tác' },
  content: { name: 'Content Studio', subtitle: 'Soạn thảo bài viết, email, kịch bản & nội dung đa phong cách' },
  editor: { name: 'AI Editor', subtitle: 'Biên tập theo vùng chọn, Undo/Redo & lịch sử phiên bản' },
  projects: { name: 'My Projects', subtitle: 'Tổ chức dự án, gắn tag & nhóm tài liệu theo chủ đề' },
  files: { name: 'File Manager', subtitle: 'Quản lý toàn bộ tài liệu gốc và sản phẩm đã xuất bản' },
  settings: { name: 'Settings', subtitle: 'Giao diện, ngôn ngữ đầu ra mặc định & sao lưu cục bộ' },
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeModule, setActiveModule, prefs, toggleTheme, setSearchOpen, projects, documents } =
    useWorkspace();
  const [mobileOpen, setMobileOpen] = useState(false);

  const meta = MODULE_TITLES[activeModule];

  const handleNav = (id: ModuleId) => {
    setActiveModule(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#131720] border-r border-slate-200 dark:border-white/[0.08]">
      <div className="flex items-center justify-between h-16 px-5 border-b border-slate-200 dark:border-white/[0.08] shrink-0">
        <button
          onClick={() => handleNav('dashboard')}
          className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap shrink-0"
        >
          FORGE AI
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          aria-label="Đóng menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#2563EB]/10 dark:bg-[#4F7CFF]/15 text-[#2563EB] dark:text-[#7DA0FF]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-white/[0.08] shrink-0 text-xs text-slate-500 dark:text-slate-400 space-y-1">
        <div className="flex items-center justify-between tabular-nums">
          <span>Dự án</span>
          <span className="text-[#0F172A] dark:text-[#E2E8F0] font-medium">{projects.length}</span>
        </div>
        <div className="flex items-center justify-between tabular-nums">
          <span>Tài liệu nguồn</span>
          <span className="text-[#0F172A] dark:text-[#E2E8F0] font-medium">{documents.length}</span>
        </div>
        <p className="pt-1.5 text-[11px] leading-snug text-slate-400 dark:text-slate-500">
          Lưu trữ cục bộ trên trình duyệt
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0C0F14] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/50 no-print"
          onClick={() => setMobileOpen(false)}
        >
          <aside className="w-[260px] h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#F8FAFC]/90 dark:bg-[#0C0F14]/90 backdrop-blur-md border-b border-slate-200 dark:border-white/[0.08] no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                <span className="truncate">{meta.name}</span>
              </div>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 h-9 px-3 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tìm nhanh</span>
              <span className="hidden md:inline font-mono text-[10px] text-slate-400">⌘K</span>
            </button>

            <button
              onClick={toggleTheme}
              aria-label={prefs.theme === 'dark' ? 'Chuyển sang Light Mode' : 'Chuyển sang Dark Mode'}
              title={prefs.theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              className="flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors shrink-0"
            >
              {prefs.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
