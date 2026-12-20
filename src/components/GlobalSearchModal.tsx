import React, { useMemo, useState } from 'react';
import {
  FileText,
  FolderKanban,
  GraduationCap,
  PenLine,
  Presentation,
  ScrollText,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModuleId } from '../types/forge';

interface SearchEntry {
  id: string;
  title: string;
  meta: string;
  module: ModuleId;
  handoffText?: string;
  documentId?: string;
}

export const GlobalSearchModal: React.FC = () => {
  const {
    searchOpen,
    setSearchOpen,
    setActiveModule,
    sendToModule,
    projects,
    documents,
    presentations,
    reports,
    quizzes,
    contents,
    editorDrafts,
  } = useWorkspace();
  const [query, setQuery] = useState('');

  const items = useMemo<SearchEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const all: SearchEntry[] = [
      ...projects.map((p) => ({
        id: `p_${p.id}`,
        title: p.title,
        meta: 'My Projects · Dự án',
        module: 'projects' as ModuleId,
      })),
      ...documents.map((d) => ({
        id: `d_${d.id}`,
        title: d.name,
        meta: `Document Studio · ${d.tags.join(', ') || 'Tài liệu nguồn'}`,
        module: 'documents' as ModuleId,
        documentId: d.id,
      })),
      ...presentations.map((p) => ({
        id: `s_${p.id}`,
        title: p.title,
        meta: `Slide Generator · ${p.slides.length} slide`,
        module: 'slides' as ModuleId,
      })),
      ...reports.map((r) => ({
        id: `r_${r.id}`,
        title: r.title,
        meta: `Report Builder · ${r.sections.length} mục`,
        module: 'reports' as ModuleId,
      })),
      ...quizzes.map((qz) => ({
        id: `q_${qz.id}`,
        title: qz.title,
        meta: `Quiz Maker · ${qz.questions.length} câu hỏi`,
        module: 'quizzes' as ModuleId,
      })),
      ...contents.map((c) => ({
        id: `c_${c.id}`,
        title: c.title,
        meta: `Content Studio · ${c.kind}`,
        module: 'content' as ModuleId,
      })),
      ...editorDrafts.map((ed) => ({
        id: `e_${ed.id}`,
        title: ed.title,
        meta: 'AI Editor · Bản thảo',
        module: 'editor' as ModuleId,
        handoffText: ed.content,
      })),
    ];

    if (!q) return all.slice(0, 10);
    return all.filter(
      (item) => item.title.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q)
    );
  }, [query, projects, documents, presentations, reports, quizzes, contents, editorDrafts]);

  if (!searchOpen) return null;

  const quickNav: Array<{ id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'documents', label: 'Document Studio', icon: FileText },
    { id: 'slides', label: 'Slide Generator', icon: Presentation },
    { id: 'reports', label: 'Report Builder', icon: ScrollText },
    { id: 'quizzes', label: 'Quiz Maker', icon: GraduationCap },
    { id: 'content', label: 'Content Studio', icon: Sparkles },
    { id: 'editor', label: 'AI Editor', icon: PenLine },
  ];

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-[12vh] px-4 bg-black/55 backdrop-blur-[2px] no-print"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-white/[0.08]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearchOpen(false);
            }}
            placeholder="Tìm dự án, tài liệu, slide, báo cáo, câu hỏi..."
            className="flex-1 bg-transparent text-sm text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={() => setSearchOpen(false)}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Đóng tìm kiếm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          <div className="px-2.5 pt-2 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Mở nhanh module
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 mb-3">
            {quickNav.map((nav) => {
              const Icon = nav.icon;
              return (
                <button
                  key={nav.id}
                  onClick={() => {
                    setActiveModule(nav.id);
                    setSearchOpen(false);
                  }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#0F172A] dark:text-[#E2E8F0] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                >
                  <Icon className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#4F7CFF] shrink-0" />
                  <span className="truncate">{nav.label}</span>
                </button>
              );
            })}
          </div>

          <div className="px-2.5 pt-1 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 border-t border-slate-200/70 dark:border-white/[0.06]">
            Kết quả trong workspace ({items.length})
          </div>
          {items.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Không tìm thấy mục nào khớp từ khóa.
            </div>
          ) : (
            <div className="space-y-0.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.documentId) {
                      sendToModule({ target: 'documents', documentIds: [item.documentId] });
                    } else if (item.handoffText) {
                      sendToModule({
                        target: 'editor',
                        initialTitle: item.title,
                        initialText: item.handoffText,
                      });
                    } else {
                      setActiveModule(item.module);
                    }
                    setSearchOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {item.meta}
                    </div>
                  </div>
                  <FolderKanban className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
