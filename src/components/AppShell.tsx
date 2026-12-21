import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ExternalLink,
  FileText,
  FolderKanban,
  FolderOpen,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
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
import { useEcosystem } from '../context/EcosystemContext';
import { sanitizeSafeHttpUrl } from '../lib/ecosystem';
import { ModuleId } from '../types/forge';

interface NavGroup {
  label: string;
  items: Array<{
    id: ModuleId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Tổng quan',
    items: [{ id: 'dashboard', label: 'Dashboard', shortLabel: 'Tổng quan', icon: LayoutDashboard }],
  },
  {
    label: 'Không gian sáng tạo',
    items: [
      { id: 'documents', label: 'Document Studio', shortLabel: 'Tài liệu', icon: FileText },
      { id: 'slides', label: 'Slide Generator', shortLabel: 'Slide', icon: Presentation },
      { id: 'reports', label: 'Report Builder', shortLabel: 'Báo cáo', icon: ScrollText },
      { id: 'quizzes', label: 'Quiz Maker', shortLabel: 'Quiz', icon: GraduationCap },
      { id: 'content', label: 'Content Studio', shortLabel: 'Nội dung', icon: Sparkles },
      { id: 'editor', label: 'AI Editor', shortLabel: 'Editor', icon: PenLine },
    ],
  },
  {
    label: 'Thư viện & hệ thống',
    items: [
      { id: 'ecosystem', label: 'Ecosystem', shortLabel: 'Ecosystem', icon: Inbox },
      { id: 'projects', label: 'My Projects', shortLabel: 'Dự án', icon: FolderKanban },
      { id: 'files', label: 'File Manager', shortLabel: 'Tệp tin', icon: FolderOpen },
      { id: 'settings', label: 'Settings', shortLabel: 'Cài đặt', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const MOBILE_PRIMARY_TABS: Array<{
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'documents', label: 'Tài liệu', icon: FileText },
  { id: 'slides', label: 'Slide', icon: Presentation },
  { id: 'editor', label: 'Editor', icon: PenLine },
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
  ecosystem: { name: 'Ecosystem', subtitle: 'Hộp thư gói tin chia sẻ NEXUS AI ↔ FORGE AI & nhật ký kiểm tra' },
  settings: { name: 'Settings', subtitle: 'Giao diện, quyền hệ sinh thái & sao lưu cục bộ' },
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeModule, setActiveModule, prefs, toggleTheme, setSearchOpen, projects, documents, notify } =
    useWorkspace();
  const { pendingPackets } = useEcosystem();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  const meta = MODULE_TITLES[activeModule];
  const isMobileOtherActive = !MOBILE_PRIMARY_TABS.some((t) => t.id === activeModule);
  const safeNexusUrl = sanitizeSafeHttpUrl(prefs.nexusUrl);
  const pendingCount = pendingPackets.length;

  useEffect(() => {
    if (!switcherOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [switcherOpen]);

  const handleNav = (id: ModuleId) => {
    setActiveModule(id);
    setDrawerOpen(false);
    setMoreSheetOpen(false);
  };

  const renderExpandedSidebar = (isDrawer = false) => (
    <div className="flex flex-col h-full bg-white dark:bg-[#131720] border-r border-slate-200 dark:border-white/[0.08]">
      <div className="flex items-center justify-between h-14 lg:h-16 px-4 border-b border-slate-200 dark:border-white/[0.08] shrink-0">
        <button
          onClick={() => handleNav('dashboard')}
          className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap shrink-0"
        >
          FORGE AI
        </button>
        {isDrawer ? (
          <button
            onClick={() => setDrawerOpen(false)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            aria-label="Đóng menu"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={() => setDesktopCollapsed(true)}
            className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            title="Thu gọn sidebar"
            aria-label="Thu gọn sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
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
                    className={`w-full min-h-[40px] flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#2563EB]/10 dark:bg-[#4F7CFF]/15 text-[#2563EB] dark:text-[#7DA0FF]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate flex-1 text-left">{item.label}</span>
                    {item.id === 'ecosystem' && pendingCount > 0 && (
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-[#2563EB] dark:text-[#7DA0FF]">
                        {pendingCount}
                      </span>
                    )}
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

  const renderIconRail = (showExpandButton: boolean) => (
    <div className="flex flex-col items-center h-full bg-white dark:bg-[#131720] border-r border-slate-200 dark:border-white/[0.08] py-3 gap-2">
      <button
        onClick={() => (showExpandButton ? setDesktopCollapsed(false) : setDrawerOpen(true))}
        className="w-11 h-11 flex items-center justify-center rounded-xl font-display text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
        title={showExpandButton ? 'Mở rộng sidebar' : 'Mở danh sách module'}
        aria-label={showExpandButton ? 'Mở rộng sidebar' : 'Mở danh sách module'}
      >
        {showExpandButton ? <PanelLeftOpen className="w-4 h-4" /> : <Menu className="w-5 h-5" />}
      </button>

      <div className="w-8 h-px bg-slate-200 dark:bg-white/[0.08] my-1" />

      <nav className="flex-1 overflow-y-auto flex flex-col items-center gap-1 w-full px-2">
        {ALL_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`w-11 h-11 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                active
                  ? 'bg-[#2563EB]/12 dark:bg-[#4F7CFF]/18 text-[#2563EB] dark:text-[#7DA0FF]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0C0F14] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Desktop Sidebar (full or collapsible icon rail on >= 1024px) */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen no-print ${
          desktopCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        {desktopCollapsed ? renderIconRail(true) : renderExpandedSidebar(false)}
      </aside>

      {/* Tablet Icon Rail (768px - 1023px) */}
      <aside className="hidden md:block lg:hidden w-[72px] shrink-0 sticky top-0 h-screen no-print">
        {renderIconRail(false)}
      </aside>

      {/* Expandable Drawer (Tablet menu button or fallback) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/50 backdrop-blur-[1px] no-print"
          onClick={() => setDrawerOpen(false)}
        >
          <aside className="w-[272px] max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            {renderExpandedSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-3.5 sm:px-6 flex items-center justify-between gap-3 bg-[#F8FAFC]/90 dark:bg-[#0C0F14]/90 backdrop-blur-md border-b border-slate-200 dark:border-white/[0.08] no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="md:hidden min-w-[40px] min-h-[40px] -ml-1 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm sm:text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                <span className="truncate">{meta.name}</span>
              </div>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact App Switcher (FORGE AI & NEXUS AI only) */}
            <div ref={switcherRef} className="relative">
              <button
                onClick={() => setSwitcherOpen((v) => !v)}
                aria-label="Chuyển ứng dụng trong hệ sinh thái"
                title="Chuyển ứng dụng"
                className="flex items-center justify-center gap-1.5 h-10 md:h-9 min-w-[40px] md:min-w-0 px-2.5 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Ứng dụng</span>
              </button>

              {switcherOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 shadow-xl p-1.5 z-50 space-y-1">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">
                    Hệ sinh thái AI
                  </div>
                  <button
                    onClick={() => {
                      setSwitcherOpen(false);
                      handleNav('dashboard');
                    }}
                    className="w-full px-3 py-2 rounded-lg text-left bg-[#2563EB]/10 dark:bg-[#4F7CFF]/15 text-[#2563EB] dark:text-[#7DA0FF] text-xs"
                  >
                    <div className="font-semibold">FORGE AI</div>
                    <div className="text-[11px] opacity-80">Đang mở · Studio tài liệu</div>
                  </button>

                  {safeNexusUrl ? (
                    <a
                      href={safeNexusUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setSwitcherOpen(false)}
                      className="w-full px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-slate-100 dark:hover:bg-white/[0.06] text-xs text-[#0F172A] dark:text-[#F1F5F9]"
                    >
                      <div>
                        <div className="font-semibold">NEXUS AI</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Mở trung tâm nghiên cứu
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </a>
                  ) : (
                    <button
                      onClick={() => {
                        setSwitcherOpen(false);
                        handleNav('settings');
                        notify('info', 'Nhập đường dẫn NEXUS AI trong Settings để bật chuyển nhanh.');
                      }}
                      className="w-full px-3 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-white/[0.06] text-xs text-[#0F172A] dark:text-[#F1F5F9]"
                    >
                      <div className="font-semibold">NEXUS AI</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Chưa cấu hình URL · Mở Settings
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Header Ecosystem Inbox button */}
            <button
              onClick={() => handleNav('ecosystem')}
              aria-label="Hộp thư Ecosystem"
              title="Hộp thư Ecosystem"
              className={`flex items-center justify-center gap-1.5 h-10 md:h-9 min-w-[40px] md:min-w-0 px-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeModule === 'ecosystem'
                  ? 'border-[#2563EB] dark:border-[#4F7CFF] bg-[#2563EB]/10 dark:bg-[#4F7CFF]/15 text-[#2563EB] dark:text-[#7DA0FF]'
                  : 'bg-white dark:bg-[#131720] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <Inbox className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" />
              <span className="hidden md:inline">Inbox</span>
              {pendingCount > 0 && (
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#2563EB] dark:text-[#7DA0FF]">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Tìm nhanh"
              className="flex items-center justify-center gap-2 h-10 md:h-9 min-w-[40px] md:min-w-0 px-2.5 md:px-3 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4 md:w-3.5 md:h-3.5" />
              <span className="hidden sm:inline">Tìm nhanh</span>
              <span className="hidden lg:inline font-mono text-[10px] text-slate-400">⌘K</span>
            </button>

            <button
              onClick={toggleTheme}
              aria-label={prefs.theme === 'dark' ? 'Chuyển sang Light Mode' : 'Chuyển sang Dark Mode'}
              title={prefs.theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              className="flex items-center justify-center w-10 h-10 md:w-9 md:h-9 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors shrink-0"
            >
              {prefs.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-3.5 sm:p-5 lg:p-8 pb-24 md:pb-6 lg:pb-8">{children}</main>
      </div>

      {/* Mobile Bottom Tab Bar (< 768px) — compact 60px + safe area */}
      <nav
        aria-label="Điều hướng chính trên di động"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#131720]/95 backdrop-blur-md border-t border-slate-200 dark:border-white/[0.08] pb-safe no-print"
      >
        <div className="grid grid-cols-5 h-[60px]">
          {MOBILE_PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleNav(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[10px] font-medium transition-colors ${
                  active
                    ? 'text-[#2563EB] dark:text-[#7DA0FF]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-[19px] h-[19px]" />
                <span className="truncate max-w-full px-1">{tab.label}</span>
              </button>
            );
          })}

          <button
            onClick={() => setMoreSheetOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[10px] font-medium transition-colors ${
              isMobileOtherActive || moreSheetOpen
                ? 'text-[#2563EB] dark:text-[#7DA0FF]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="w-[19px] h-[19px]" />
            <span>Thêm</span>
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet for all modules */}
      {moreSheetOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-end no-print"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            className="w-full max-h-[82dvh] overflow-y-auto rounded-t-2xl bg-white dark:bg-[#131720] border-t border-slate-200 dark:border-white/10 p-4 pb-8 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto" />
            <div className="flex items-center justify-between px-1">
              <span className="font-display text-base font-semibold">Tất cả công cụ FORGE AI</span>
              <button
                onClick={() => setMoreSheetOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {ALL_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`flex items-center gap-2.5 min-h-[48px] px-3.5 rounded-xl border text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#2563EB] dark:border-[#4F7CFF] bg-[#2563EB]/10 dark:bg-[#4F7CFF]/15 text-[#2563EB] dark:text-[#7DA0FF]'
                        : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0C0F14] text-[#0F172A] dark:text-[#E2E8F0]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
