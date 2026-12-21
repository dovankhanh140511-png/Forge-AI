import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from 'recharts';
import { Download, FileText, Loader2, Pencil, Plus, Printer, Send, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useEcosystem } from '../context/EcosystemContext';
import { Citation, ReportChart, ReportDoc, ReportSection, ReportType } from '../types/forge';
import { aiGenerateReport } from '../lib/aiClient';
import { uid } from '../lib/storage';
import { exportReportDocx, exportReportMarkdown } from '../lib/exporters';
import {
  buildReportMarkdownPayload,
  collectCitations,
  formatCitationsForPrompt,
} from '../lib/ecosystem';
import { MarkdownView } from '../components/MarkdownView';
import { CitationsBlock } from '../components/CitationsBlock';
import { compactContextText } from '../lib/fileParser';

const CHART_COLORS = ['#4F7CFF', '#10B981', '#F59E0B', '#0EA5E9', '#8B5CF6', '#EC4899'];

const REPORT_TYPES: Array<{ id: ReportType; label: string }> = [
  { id: 'research', label: 'Báo cáo nghiên cứu' },
  { id: 'academic', label: 'Báo cáo học tập' },
  { id: 'study_guide', label: 'Study Guide / Cẩm nang học tập' },
  { id: 'project', label: 'Báo cáo dự án' },
  { id: 'analysis', label: 'Báo cáo phân tích' },
];

const ReportChartBlock: React.FC<{ chart: ReportChart }> = ({ chart }) => {
  return (
    <div className="my-5 p-4 rounded-xl bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/[0.08]">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
          {chart.title}
        </div>
        {chart.unit && (
          <span className="text-xs text-slate-500 dark:text-slate-400">Đơn vị: {chart.unit}</span>
        )}
      </div>
      <div className="w-full h-64">
        <ResponsiveContainer width="100%" height="100%">
          {chart.type === 'line' ? (
            <LineChart data={chart.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 12, fill: '#94A3B8' }} />
              <Tooltip />
              <Line type="monotone" dataKey="value" name={chart.primaryLabel} stroke="#4F7CFF" strokeWidth={2.5} />
            </LineChart>
          ) : chart.type === 'area' ? (
            <AreaChart data={chart.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 12, fill: '#94A3B8' }} />
              <Tooltip />
              <Area type="monotone" dataKey="value" name={chart.primaryLabel} stroke="#4F7CFF" fill="#4F7CFF" fillOpacity={0.2} />
            </AreaChart>
          ) : chart.type === 'pie' ? (
            <PieChart>
              <Tooltip />
              <Pie data={chart.data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                {chart.data.map((_d, idx) => (
                  <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Pie>
            </PieChart>
          ) : (
            <BarChart data={chart.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 12, fill: '#94A3B8' }} />
              <Tooltip />
              <Bar dataKey="value" name={chart.primaryLabel} fill="#4F7CFF" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export const ReportBuilderView: React.FC = () => {
  const {
    reports,
    documents,
    prefs,
    saveReport,
    removeReport,
    logHistory,
    notify,
    handoff,
    consumeHandoff,
  } = useWorkspace();
  const { openSendModal } = useEcosystem();

  const [mode, setMode] = useState<'create' | 'view'>(reports.length > 0 ? 'view' : 'create');
  const [activeId, setActiveId] = useState<string | null>(reports[0]?.id ?? null);
  const [editing, setEditing] = useState(false);

  const [topic, setTopic] = useState('');
  const [reportType, setReportType] = useState<ReportType>('research');
  const [author, setAuthor] = useState('FORGE AI Studio');
  const [sectionCount, setSectionCount] = useState(5);
  const [language, setLanguage] = useState<'vi' | 'en'>(prefs.defaultLanguage);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [pendingCitations, setPendingCitations] = useState<Citation[]>([]);
  const [pendingPacketId, setPendingPacketId] = useState<string | undefined>(undefined);
  const [generating, setGenerating] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const activeReport = reports.find((r) => r.id === activeId) ?? reports[0] ?? null;

  useEffect(() => {
    if (handoff && handoff.target === 'reports') {
      if (handoff.initialTitle) setTopic(handoff.initialTitle);
      if (handoff.documentIds?.length) setSelectedDocIds(handoff.documentIds);
      if (handoff.forgeOutputHint === 'study_guide') {
        setReportType('study_guide');
      } else if (handoff.forgeOutputHint === 'report') {
        setReportType('research');
      }
      setPendingCitations(handoff.citations ?? []);
      setPendingPacketId(handoff.sourcePacketId);
      setMode('create');
      consumeHandoff();
    }
  }, [handoff, consumeHandoff]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    try {
      const mergedCitations = collectCitations(pendingCitations, documents, selectedDocIds);
      const sourceText = compactContextText(
        documents
          .filter((d) => selectedDocIds.includes(d.id))
          .map((d) => `--- ${d.name} ---\n${d.extractedText}`)
          .join('\n\n') + formatCitationsForPrompt(mergedCitations),
        60000
      );

      const res = await aiGenerateReport({
        topic: topic.trim(),
        reportType,
        sourceText,
        language,
        author,
        sectionCount,
      });

      const now = Date.now();
      const report: ReportDoc = {
        id: uid('rep'),
        projectId: null,
        title: res.title,
        subtitle: res.subtitle,
        reportType,
        author,
        executiveSummary: res.executiveSummary,
        language,
        sourceDocumentIds: selectedDocIds,
        citations: mergedCitations,
        sourcePacketId: pendingPacketId,
        sections: res.sections.map((s) => ({ ...s, id: uid('sec') })),
        createdAt: now,
        updatedAt: now,
      };
      await saveReport(report);
      setPendingCitations([]);
      setPendingPacketId(undefined);
      setActiveId(report.id);
      setMode('view');
      await logHistory({
        module: 'reports',
        title: report.title,
        targetId: report.id,
        action: 'Tạo báo cáo',
        summary: `${report.sections.length} chương mục · ${reportType}.`,
      });
      notify('success', `Đã tạo báo cáo "${report.title}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi khi tạo báo cáo.');
    } finally {
      setGenerating(false);
    }
  };

  const updateSection = async (secId: string, patch: Partial<ReportSection>) => {
    if (!activeReport) return;
    const sections = activeReport.sections.map((s) => (s.id === secId ? { ...s, ...patch } : s));
    await saveReport({ ...activeReport, sections, updatedAt: Date.now() });
  };

  const addSection = async () => {
    if (!activeReport) return;
    const next: ReportSection = {
      id: uid('sec'),
      heading: 'Mục bổ sung',
      content: 'Nhập nội dung cho mục mới tại đây...',
    };
    await saveReport({ ...activeReport, sections: [...activeReport.sections, next], updatedAt: Date.now() });
    setEditing(true);
  };

  const handleDocx = async () => {
    if (!activeReport) return;
    setExportingDocx(true);
    try {
      await exportReportDocx(activeReport);
      notify('success', `Đã xuất "${activeReport.title}.docx".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi xuất tệp DOCX.');
    } finally {
      setExportingDocx(false);
    }
  };

  const handlePrintPdf = () => {
    notify('info', 'Chọn "Lưu dưới dạng PDF" trong hộp thoại in để giữ trọn vẹn dấu tiếng Việt.');
    setTimeout(() => window.print(), 120);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
            <button
              onClick={() => setMode('create')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                mode === 'create'
                  ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Tạo báo cáo mới
            </button>
            <button
              onClick={() => setMode('view')}
              disabled={!activeReport}
              className={`px-3 py-1.5 rounded-md text-xs font-medium disabled:opacity-40 ${
                mode === 'view'
                  ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Xem & biên tập
            </button>
          </div>

          {reports.length > 0 && mode === 'view' && (
            <select
              value={activeReport?.id ?? ''}
              onChange={(e) => setActiveId(e.target.value)}
              className="h-9 px-3 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-xs max-w-[260px]"
            >
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {mode === 'view' && activeReport && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setEditing((v) => !v)}
              className={`h-9 px-3 rounded-lg text-xs font-medium border flex items-center gap-1.5 ${
                editing
                  ? 'border-[#2563EB] text-[#2563EB] dark:border-[#4F7CFF] dark:text-[#7DA0FF]'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              {editing ? 'Hoàn tất sửa' : 'Chỉnh sửa'}
            </button>
            <button
              onClick={() => {
                exportReportMarkdown(activeReport);
                notify('success', 'Đã xuất Markdown.');
              }}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              MD
            </button>
            <button
              onClick={handlePrintPdf}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              onClick={() => openSendModal(buildReportMarkdownPayload(activeReport))}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-[#2563EB]/40 dark:border-[#4F7CFF]/40 text-[#2563EB] dark:text-[#7DA0FF] bg-[#2563EB]/5 dark:bg-[#4F7CFF]/10 hover:bg-[#2563EB]/10 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Gửi về NEXUS AI
            </button>
            <button
              onClick={handleDocx}
              disabled={exportingDocx}
              className="h-9 px-3.5 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white flex items-center gap-1.5 disabled:opacity-60"
            >
              {exportingDocx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Xuất DOCX
            </button>
          </div>
        )}
      </div>

      {mode === 'create' && (
        <form
          onSubmit={handleGenerate}
          className="max-w-3xl mx-auto p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-5 no-print"
        >
          <div>
            <h2 className="font-display text-lg font-semibold">Xây dựng báo cáo mới</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              AI tự lập mục lục, các chương phân tích, bảng dữ liệu và biểu đồ tương tác (Recharts) khi tài liệu có số liệu.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Chủ đề / Tiêu đề báo cáo</label>
            <input
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ví dụ: Báo cáo đánh giá tác động AI trong giảng dạy đại học 2026"
              className="w-full h-11 px-3.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Loại báo cáo</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as ReportType)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
              >
                {REPORT_TYPES.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Số chương / mục</label>
              <input
                type="number"
                min={3}
                max={8}
                value={sectionCount}
                onChange={(e) => setSectionCount(Math.max(3, Math.min(8, Number(e.target.value) || 5)))}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Tác giả / Nhóm thực hiện</label>
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Ngôn ngữ</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'vi' | 'en')}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </div>
          </div>

          {documents.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Chọn tài liệu nguồn tham chiếu (khuyên dùng)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                {documents.map((d) => {
                  const checked = selectedDocIds.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                        checked
                          ? 'border-[#2563EB] dark:border-[#4F7CFF] bg-[#2563EB]/5'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedDocIds((prev) =>
                            checked ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                          )
                        }
                      />
                      <span className="truncate">{d.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {collectCitations(pendingCitations, documents, selectedDocIds).length > 0 && (
            <CitationsBlock
              citations={collectCitations(pendingCitations, documents, selectedDocIds)}
              title="Trích dẫn gốc sẽ được bảo toàn trong báo cáo"
              compact
            />
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={generating}
              className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white flex items-center gap-2 disabled:opacity-60"
            >
              {generating && <Loader2 className="w-4 h-4 animate-spin" />}
              {generating ? 'Đang dựng báo cáo...' : 'Tạo báo cáo'}
            </button>
          </div>
        </form>
      )}

      {mode === 'view' && activeReport && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* TOC sidebar */}
          <aside className="lg:col-span-3 p-4 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] lg:sticky lg:top-20 space-y-3 no-print">
            <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">Mục lục</div>
            <nav className="space-y-1.5 text-xs">
              <a
                href="#rep-summary"
                className="block text-slate-600 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-[#7DA0FF]"
              >
                Tóm tắt điều hành
              </a>
              {activeReport.sections.map((sec, i) => (
                <a
                  key={sec.id}
                  href={`#sec-${sec.id}`}
                  className="block text-slate-600 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-[#7DA0FF] truncate"
                >
                  {i + 1}. {sec.heading}
                </a>
              ))}
            </nav>
            <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.06] space-y-2">
              <button
                onClick={addSection}
                className="w-full py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm mục mới
              </button>
              <button
                onClick={async () => {
                  await removeReport(activeReport.id);
                  setActiveId(null);
                  setMode('create');
                  notify('info', 'Đã xóa báo cáo.');
                }}
                className="w-full py-1.5 rounded-lg text-xs text-rose-500 hover:bg-rose-500/10 flex items-center justify-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa báo cáo
              </button>
            </div>
          </aside>

          {/* Report body */}
          <article className="lg:col-span-9 p-6 sm:p-10 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-8">
            <header className="pb-6 border-b border-slate-200 dark:border-white/[0.08] space-y-2">
              <div className="text-xs font-medium text-[#2563EB] dark:text-[#7DA0FF]">
                {REPORT_TYPES.find((r) => r.id === activeReport.reportType)?.label}
              </div>
              {editing ? (
                <>
                  <input
                    value={activeReport.title}
                    onChange={(e) =>
                      saveReport({ ...activeReport, title: e.target.value, updatedAt: Date.now() })
                    }
                    className="w-full font-display text-2xl sm:text-3xl font-bold bg-transparent border-b border-slate-300 dark:border-white/20 pb-1 focus:outline-none"
                  />
                  <input
                    value={activeReport.subtitle}
                    onChange={(e) =>
                      saveReport({ ...activeReport, subtitle: e.target.value, updatedAt: Date.now() })
                    }
                    className="w-full text-sm text-slate-500 bg-transparent focus:outline-none"
                  />
                </>
              ) : (
                <>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                    {activeReport.title}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
                    {activeReport.subtitle}
                  </p>
                </>
              )}
              <div className="text-xs text-slate-400 pt-2">
                {activeReport.author} · {new Date(activeReport.updatedAt).toLocaleDateString('vi-VN')}
              </div>
            </header>

            <section id="rep-summary" className="space-y-2">
              <h2 className="font-display text-lg font-semibold">Tóm tắt điều hành</h2>
              {editing ? (
                <textarea
                  rows={4}
                  value={activeReport.executiveSummary}
                  onChange={(e) =>
                    saveReport({ ...activeReport, executiveSummary: e.target.value, updatedAt: Date.now() })
                  }
                  className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
                />
              ) : (
                <p className="text-[15px] leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                  {activeReport.executiveSummary}
                </p>
              )}
            </section>

            {activeReport.sections.map((sec, idx) => (
              <section key={sec.id} id={`sec-${sec.id}`} className="space-y-4 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                {editing ? (
                  <div className="space-y-3">
                    <input
                      value={sec.heading}
                      onChange={(e) => updateSection(sec.id, { heading: e.target.value })}
                      className="w-full font-display text-xl font-semibold bg-slate-50 dark:bg-[#0C0F14] px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10"
                    />
                    <textarea
                      rows={7}
                      value={sec.content}
                      onChange={(e) => updateSection(sec.id, { content: e.target.value })}
                      className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm leading-relaxed"
                    />
                  </div>
                ) : (
                  <>
                    <h2 className="font-display text-xl font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {idx + 1}. {sec.heading}
                    </h2>
                    <MarkdownView content={sec.content} />
                  </>
                )}

                {sec.table && sec.table.headers.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
                    <div className="px-4 py-2 text-xs font-semibold bg-slate-100 dark:bg-white/[0.04] border-b border-slate-200 dark:border-white/10">
                      {sec.table.caption}
                    </div>
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-white/10">
                          {sec.table.headers.map((h, hi) => (
                            <th key={hi} className="px-4 py-2.5 text-left font-medium">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                        {sec.table.rows.map((row, ri) => (
                          <tr key={ri}>
                            {sec.table!.headers.map((_h, ci) => (
                              <td key={ci} className="px-4 py-2 tabular-nums text-slate-600 dark:text-slate-300">
                                {row[ci] ?? ''}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {sec.chart && sec.chart.data.length > 0 && <ReportChartBlock chart={sec.chart} />}
              </section>
            ))}

            {activeReport.citations && activeReport.citations.length > 0 && (
              <section className="pt-4 border-t border-slate-200/70 dark:border-white/[0.06]">
                <CitationsBlock citations={activeReport.citations} />
              </section>
            )}
          </article>
        </div>
      )}
    </div>
  );
};
