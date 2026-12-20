import React, { useMemo, useState } from 'react';
import { Copy, FolderPlus, Pencil, Search, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { Project } from '../types/forge';
import { uid } from '../lib/storage';
import { PROJECT_COLORS } from '../lib/themes';
import { formatRelativeTime } from '../lib/fileParser';

export const ProjectsView: React.FC = () => {
  const {
    projects,
    documents,
    presentations,
    reports,
    quizzes,
    contents,
    saveProject,
    removeProject,
    notify,
    setActiveModule,
    setActiveProjectId,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title'>('updated');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setTagsText('');
    setColor(PROJECT_COLORS[0]);
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setTitle(p.title);
    setDescription(p.description);
    setTagsText(p.tags.join(', '));
    setColor(p.color);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = Date.now();
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const project: Project = editing
      ? { ...editing, title: title.trim(), description: description.trim(), tags, color, updatedAt: now }
      : {
          id: uid('proj'),
          title: title.trim(),
          description: description.trim(),
          tags,
          color,
          createdAt: now,
          updatedAt: now,
        };
    await saveProject(project);
    notify('success', editing ? 'Đã cập nhật dự án.' : 'Đã tạo dự án mới.');
    setModalOpen(false);
  };

  const duplicateProject = async (p: Project) => {
    const now = Date.now();
    await saveProject({
      ...p,
      id: uid('proj'),
      title: `${p.title} (Bản sao)`,
      createdAt: now,
      updatedAt: now,
    });
    notify('success', 'Đã nhân bản dự án.');
  };

  const getCounts = (pid: string) => ({
    docs: documents.filter((d) => d.projectId === pid).length,
    slides: presentations.filter((s) => s.projectId === pid).length,
    reports: reports.filter((r) => r.projectId === pid).length,
    quizzes: quizzes.filter((q) => q.projectId === pid).length,
    contents: contents.filter((c) => c.projectId === pid).length,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) => (sortBy === 'updated' ? b.updatedAt - a.updatedAt : a.title.localeCompare(b.title)));
  }, [projects, query, sortBy]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
            My Projects
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tổ chức tài liệu nguồn, slide, báo cáo và đề kiểm tra theo từng dự án.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
        >
          <FolderPlus className="w-4 h-4" />
          Tạo dự án mới
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm dự án hoặc tag..."
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB] dark:focus:border-[#4F7CFF]"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] self-start">
          <button
            onClick={() => setSortBy('updated')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              sortBy === 'updated'
                ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Mới cập nhật
          </button>
          <button
            onClick={() => setSortBy('title')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              sortBy === 'title'
                ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Theo tên A–Z
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {projects.length === 0
              ? 'Chưa có dự án nào. Hãy tạo dự án đầu tiên để nhóm tài liệu gọn gàng hơn.'
              : 'Không tìm thấy dự án khớp từ khóa.'}
          </p>
          {projects.length === 0 && (
            <button
              onClick={openCreate}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90"
            >
              Tạo dự án đầu tiên
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const c = getCounts(p.id);
            const totalItems = c.docs + c.slides + c.reports + c.quizzes + c.contents;
            return (
              <div
                key={p.id}
                className="p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                      {p.title}
                    </h3>
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 mt-1.5"
                      style={{ backgroundColor: p.color }}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                    {p.description || 'Chưa có mô tả dự án.'}
                  </p>
                  {p.tags.length > 0 && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {p.tags.join(' · ')}
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.06]">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {totalItems} mục · {c.docs} tài liệu · {c.slides} slide
                    </span>
                    <span>{formatRelativeTime(p.updatedAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => {
                        setActiveProjectId(p.id);
                        setActiveModule('files');
                      }}
                      className="text-xs font-medium text-[#2563EB] dark:text-[#7DA0FF] hover:underline"
                    >
                      Mở trong File Manager
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEdit(p)}
                        aria-label="Sửa dự án"
                        className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => duplicateProject(p)}
                        aria-label="Nhân bản dự án"
                        className="p-1.5 rounded-md text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === p.id ? (
                        <button
                          onClick={async () => {
                            await removeProject(p.id);
                            setConfirmDeleteId(null);
                            notify('info', 'Đã xóa dự án.');
                          }}
                          className="px-2 py-1 rounded-md text-xs font-medium bg-rose-600 text-white hover:bg-rose-700"
                        >
                          Xác nhận xóa
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(p.id)}
                          aria-label="Xóa dự án"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {editing ? 'Chỉnh sửa dự án' : 'Tạo dự án mới'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Tên dự án</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Luận văn tốt nghiệp 2026"
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Mô tả</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mục tiêu và phạm vi của dự án..."
                className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Tag phân loại (phân cách bằng dấu phẩy)
              </label>
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Nghiên cứu, Slide, Quý 4"
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Màu nhận diện</label>
              <div className="flex items-center gap-2">
                {PROJECT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={`w-7 h-7 rounded-lg transition-transform ${
                      color === hex ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#131720] scale-105' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Chọn màu ${hex}`}
                  />
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90"
              >
                {editing ? 'Lưu thay đổi' : 'Tạo dự án'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
