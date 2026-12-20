import React from 'react';
import {
  ArrowRight,
  Clock,
  Database,
  FileText,
  GraduationCap,
  PenLine,
  Presentation,
  ScrollText,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ModuleId } from '../types/forge';
import { formatRelativeTime } from '../lib/fileParser';

const STUDIO_MODULES: Array<{
  id: ModuleId;
  title: string;
  desc: string;
  action: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'documents',
    title: 'Document Studio',
    desc: 'Tải lên PDF, DOCX, TXT hoặc ảnh để trích xuất, tóm tắt, đặt câu hỏi bám sát nguồn và so sánh tài liệu.',
    action: 'Phân tích tài liệu',
    icon: FileText,
  },
  {
    id: 'slides',
    title: 'Slide Generator',
    desc: 'Lập dàn ý, tạo bộ slide chỉnh sửa được với biểu đồ SVG, ảnh minh họa và xuất PPTX / HTML 16:9 / PDF.',
    action: 'Tạo bài thuyết trình',
    icon: Presentation,
  },
  {
    id: 'reports',
    title: 'Report Builder',
    desc: 'Xây dựng báo cáo học tập, nghiên cứu, dự án có mục lục, bảng dữ liệu, biểu đồ và xuất DOCX / MD / PDF.',
    action: 'Soạn báo cáo',
    icon: ScrollText,
  },
  {
    id: 'quizzes',
    title: 'Quiz Maker',
    desc: 'Tạo đề trắc nghiệm, tự luận, flashcards có đáp án giải thích và chấm điểm luyện tập tương tác.',
    action: 'Tạo bộ câu hỏi',
    icon: GraduationCap,
  },
  {
    id: 'content',
    title: 'Content Studio',
    desc: 'Sinh bài viết, email, mô tả, kịch bản và bài đăng mạng xã hội theo thời gian thực với nhiều giọng văn.',
    action: 'Viết nội dung mới',
    icon: Sparkles,
  },
  {
    id: 'editor',
    title: 'AI Editor',
    desc: 'Chọn đoạn văn bản để viết lại, rút gọn, mở rộng, sửa lỗi, chuyển bảng kèm Undo/Redo và lưu phiên bản.',
    action: 'Mở trình biên tập',
    icon: PenLine,
  },
];

export const DashboardView: React.FC = () => {
  const {
    setActiveModule,
    documents,
    presentations,
    reports,
    quizzes,
    contents,
    projects,
    history,
    loadSampleWorkspace,
    sendToModule,
  } = useWorkspace();

  const isEmpty =
    documents.length === 0 &&
    presentations.length === 0 &&
    reports.length === 0 &&
    quizzes.length === 0 &&
    contents.length === 0;

  const stats = [
    { label: 'Dự án', value: projects.length, target: 'projects' as ModuleId },
    { label: 'Tài liệu nguồn', value: documents.length, target: 'documents' as ModuleId },
    { label: 'Bài thuyết trình', value: presentations.length, target: 'slides' as ModuleId },
    { label: 'Báo cáo & nội dung', value: reports.length + contents.length, target: 'reports' as ModuleId },
  ];

  const recentDeliverables = [
    ...presentations.map((p) => ({
      id: p.id,
      title: p.title,
      kind: 'Slide Generator',
      detail: `${p.slides.length} slide`,
      updatedAt: p.updatedAt,
      module: 'slides' as ModuleId,
    })),
    ...reports.map((r) => ({
      id: r.id,
      title: r.title,
      kind: 'Report Builder',
      detail: `${r.sections.length} mục`,
      updatedAt: r.updatedAt,
      module: 'reports' as ModuleId,
    })),
    ...quizzes.map((q) => ({
      id: q.id,
      title: q.title,
      kind: 'Quiz Maker',
      detail: `${q.questions.length} câu · ${q.flashcards.length} thẻ`,
      updatedAt: q.updatedAt,
      module: 'quizzes' as ModuleId,
    })),
    ...contents.map((c) => ({
      id: c.id,
      title: c.title,
      kind: 'Content Studio',
      detail: c.kind,
      updatedAt: c.updatedAt,
      module: 'content' as ModuleId,
    })),
  ]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 6);

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Hero section */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 border-b border-slate-200 dark:border-white/[0.08]">
        <div className="max-w-2xl space-y-2.5">
          <h1
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]"
            style={{ textWrap: 'balance' }}
          >
            Biến ý tưởng và tài liệu thành sản phẩm số hoàn chỉnh
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Quy trình xuyên suốt: Đầu vào → Phân tích AI → Tạo nội dung có cấu trúc → Chỉnh sửa trực tiếp → Xuất tệp thực tế.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isEmpty && (
            <button
              onClick={loadSampleWorkspace}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-[#0F172A] dark:text-[#F1F5F9] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
            >
              <Database className="w-4 h-4 text-slate-500" />
              Nạp dữ liệu mẫu
            </button>
          )}
          <button
            onClick={() => setActiveModule('documents')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:bg-[#1D4ED8] dark:hover:bg-[#638CFF] transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Tải tài liệu mới
          </button>
        </div>
      </section>

      {/* Metrics row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <button
            key={s.label}
            onClick={() => setActiveModule(s.target)}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{s.label}</div>
            <div className="mt-2 font-display text-2xl font-bold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
              {s.value}
            </div>
          </button>
        ))}
      </section>

      {/* Module launchpad */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            Không gian sáng tạo
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            6 module tích hợp trên cùng một kho tài liệu
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {STUDIO_MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => setActiveModule(m.id)}
                className="group text-left p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] hover:border-[#2563EB]/50 dark:hover:border-[#4F7CFF]/50 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <Icon className="w-5 h-5 text-[#2563EB] dark:text-[#4F7CFF]" />
                  <h3 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {m.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {m.desc}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB] dark:text-[#7DA0FF]">
                  <span>{m.action}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Two-column recent outputs + history */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08]">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/[0.08]">
            <h2 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Sản phẩm gần đây
            </h2>
            <button
              onClick={() => setActiveModule('files')}
              className="text-xs font-medium text-[#2563EB] dark:text-[#7DA0FF] hover:underline"
            >
              Xem tất cả
            </button>
          </div>

          {recentDeliverables.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Chưa có bài thuyết trình, báo cáo hay bộ câu hỏi nào được tạo.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={() => setActiveModule('slides')}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90"
                >
                  Tạo slide đầu tiên
                </button>
                <button
                  onClick={() => loadSampleWorkspace()}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                >
                  Dùng tài liệu mẫu
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {recentDeliverables.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveModule(item.module)}
                  className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span>{item.kind}</span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span>{item.detail}</span>
                    </div>
                  </div>
                  <span className="text-xs text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                    {formatRelativeTime(item.updatedAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08]">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/[0.08]">
            <h2 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Lịch sử thao tác
            </h2>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>

          {history.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Hoạt động tải tệp và tạo nội dung AI sẽ được ghi lại tại đây.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-[340px] overflow-y-auto">
              {history.slice(0, 8).map((h) => (
                <button
                  key={h.id}
                  onClick={() =>
                    h.module === 'documents' && h.targetId
                      ? sendToModule({ target: 'documents', documentIds: [h.targetId] })
                      : setActiveModule(h.module)
                  }
                  className="w-full px-5 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#2563EB] dark:text-[#7DA0FF]">
                      {h.action}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatRelativeTime(h.createdAt)}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate mt-0.5">
                    {h.title}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {h.summary}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
