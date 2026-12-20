import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, Search, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatBytes, formatRelativeTime } from '../lib/fileParser';
import {
  exportPresentationPptx,
  exportQuizMarkdown,
  exportReportMarkdown,
  exportTextFile,
} from '../lib/exporters';
import { ModuleId } from '../types/forge';

type FilterKind = 'all' | 'document' | 'slide' | 'report' | 'quiz' | 'content' | 'draft';

export const FilesView: React.FC = () => {
  const {
    projects,
    activeProjectId,
    setActiveProjectId,
    documents,
    presentations,
    reports,
    quizzes,
    contents,
    editorDrafts,
    removeDocument,
    removePresentation,
    removeReport,
    removeQuiz,
    removeContent,
    removeEditorDraft,
    setActiveModule,
    sendToModule,
    notify,
  } = useWorkspace();

  const [filter, setFilter] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const all = [
      ...documents.map((d) => ({
        id: d.id,
        projectId: d.projectId,
        title: d.name,
        kind: 'document' as const,
        kindLabel: 'Tài liệu nguồn',
        detail: `${formatBytes(d.size)} · ${d.extractedText.length.toLocaleString('vi-VN')} ký tự`,
        updatedAt: d.updatedAt,
        module: 'documents' as ModuleId,
        onOpen: () => sendToModule({ target: 'documents', documentIds: [d.id] }),
        onExport: () => exportTextFile(`${d.name}.txt`, d.extractedText),
        onDelete: () => removeDocument(d.id),
      })),
      ...presentations.map((p) => ({
        id: p.id,
        projectId: p.projectId,
        title: p.title,
        kind: 'slide' as const,
        kindLabel: 'Slide deck',
        detail: `${p.slides.length} slide`,
        updatedAt: p.updatedAt,
        module: 'slides' as ModuleId,
        onOpen: () => setActiveModule('slides'),
        onExport: () => exportPresentationPptx(p),
        onDelete: () => removePresentation(p.id),
      })),
      ...reports.map((r) => ({
        id: r.id,
        projectId: r.projectId,
        title: r.title,
        kind: 'report' as const,
        kindLabel: 'Báo cáo',
        detail: `${r.sections.length} mục`,
        updatedAt: r.updatedAt,
        module: 'reports' as ModuleId,
        onOpen: () => setActiveModule('reports'),
        onExport: () => exportReportMarkdown(r),
        onDelete: () => removeReport(r.id),
      })),
      ...quizzes.map((qz) => ({
        id: qz.id,
        projectId: qz.projectId,
        title: qz.title,
        kind: 'quiz' as const,
        kindLabel: 'Quiz & Flashcards',
        detail: `${qz.questions.length} câu · ${qz.flashcards.length} thẻ`,
        updatedAt: qz.updatedAt,
        module: 'quizzes' as ModuleId,
        onOpen: () => setActiveModule('quizzes'),
        onExport: () => exportQuizMarkdown(qz),
        onDelete: () => removeQuiz(qz.id),
      })),
      ...contents.map((c) => ({
        id: c.id,
        projectId: c.projectId,
        title: c.title,
        kind: 'content' as const,
        kindLabel: 'Content Studio',
        detail: `${c.kind} · ${c.content.length.toLocaleString('vi-VN')} ký tự`,
        updatedAt: c.updatedAt,
        module: 'content' as ModuleId,
        onOpen: () => setActiveModule('content'),
        onExport: () => exportTextFile(`${c.title}.md`, c.content, 'text/markdown;charset=utf-8'),
        onDelete: () => removeContent(c.id),
      })),
      ...editorDrafts.map((ed) => ({
        id: ed.id,
        projectId: ed.projectId,
        title: ed.title,
        kind: 'draft' as const,
        kindLabel: 'AI Editor draft',
        detail: `${ed.content.length.toLocaleString('vi-VN')} ký tự`,
        updatedAt: ed.updatedAt,
        module: 'editor' as ModuleId,
        onOpen: () =>
          sendToModule({ target: 'editor', initialTitle: ed.title, initialText: ed.content }),
        onExport: () => exportTextFile(`${ed.title}.md`, ed.content, 'text/markdown;charset=utf-8'),
        onDelete: () => removeEditorDraft(ed.id),
      })),
    ];

    const q = query.trim().toLowerCase();
    return all
      .filter((r) => (filter === 'all' ? true : r.kind === filter))
      .filter((r) => (activeProjectId ? r.projectId === activeProjectId : true))
      .filter((r) => !q || r.title.toLowerCase().includes(q) || r.kindLabel.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [
    documents,
    presentations,
    reports,
    quizzes,
    contents,
    editorDrafts,
    filter,
    query,
    activeProjectId,
    removeDocument,
    removePresentation,
    removeReport,
    removeQuiz,
    removeContent,
    removeEditorDraft,
    setActiveModule,
    sendToModule,
  ]);

  const filterTabs: Array<{ id: FilterKind; label: string }> = [
    { id: 'all', label: 'Tất cả' },
    { id: 'document', label: 'Tài liệu' },
    { id: 'slide', label: 'Slide' },
    { id: 'report', label: 'Báo cáo' },
    { id: 'quiz', label: 'Quiz' },
    { id: 'content', label: 'Nội dung' },
    { id: 'draft', label: 'Bản thảo' },
  ];

  const getProjectTitle = (pid: string | null) =>
    pid ? projects.find((p) => p.id === pid)?.title ?? 'Không rõ dự án' : 'Chưa gắn dự án';

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
            File Manager
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Quản lý tập trung toàn bộ tệp gốc và sản phẩm đã tạo trong trình duyệt.
          </p>
        </div>
        <select
          value={activeProjectId ?? ''}
          onChange={(e) => setActiveProjectId(e.target.value || null)}
          className="h-10 px-3 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-sm text-[#0F172A] dark:text-[#F1F5F9]"
        >
          <option value="">Tất cả dự án</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] overflow-x-auto">
          {filterTabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                filter === t.id
                  ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tệp..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] overflow-x-auto">
        {rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Chưa có tệp hoặc sản phẩm nào trong bộ lọc hiện tại.
          </div>
        ) : (
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/[0.08] text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3">Tên mục</th>
                <th className="px-4 py-3">Loại</th>
                <th className="px-4 py-3 hidden md:table-cell">Dự án</th>
                <th className="px-4 py-3 hidden sm:table-cell">Chi tiết</th>
                <th className="px-4 py-3 text-right">Cập nhật</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {rows.map((row) => (
                <tr
                  key={`${row.kind}_${row.id}`}
                  className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <td className="px-5 py-3 font-medium text-[#0F172A] dark:text-[#F1F5F9] max-w-[260px] truncate">
                    {row.title}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {row.kindLabel}
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 hidden md:table-cell truncate max-w-[180px]">
                    {getProjectTitle(row.projectId)}
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 hidden sm:table-cell whitespace-nowrap tabular-nums">
                    {row.detail}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-400 whitespace-nowrap tabular-nums">
                    {formatRelativeTime(row.updatedAt)}
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={row.onOpen}
                        title="Mở"
                        className="p-1.5 rounded-md text-slate-400 hover:text-[#2563EB] dark:hover:text-[#7DA0FF] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          try {
                            await row.onExport();
                            notify('success', `Đã xuất ${row.title}.`);
                          } catch (err) {
                            notify('error', err instanceof Error ? err.message : 'Lỗi xuất tệp.');
                          }
                        }}
                        title="Tải xuống"
                        className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          await row.onDelete();
                          notify('info', 'Đã xóa mục khỏi bộ nhớ.');
                        }}
                        title="Xóa"
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
