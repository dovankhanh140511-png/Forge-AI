import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  ClipboardPaste,
  Download,
  FileText,
  GraduationCap,
  Loader2,
  PenLine,
  Plus,
  Presentation,
  ScrollText,
  Send,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useEcosystem } from '../context/EcosystemContext';
import { DocumentAnalysis, ForgeDocument } from '../types/forge';
import {
  extractImagesFromClipboardData,
  formatBytes,
  parseUploadedFile,
  readImagesFromNavigatorClipboard,
} from '../lib/fileParser';
import { aiDocumentTask, aiExtractDocument } from '../lib/aiClient';
import { uid } from '../lib/storage';
import { exportTextFile } from '../lib/exporters';
import { buildDocumentPayload } from '../lib/ecosystem';
import { MarkdownView } from '../components/MarkdownView';
import { CitationsBlock } from '../components/CitationsBlock';

type DocTaskId = 'summarize' | 'rewrite' | 'translate' | 'structure' | 'extract_data' | 'qa' | 'compare';

const DOC_TASKS: Array<{ id: DocTaskId; label: string; hint: string }> = [
  { id: 'summarize', label: 'Tóm tắt', hint: 'Tổng quan & ý chính' },
  { id: 'rewrite', label: 'Viết lại', hint: 'Mạch lạc, giữ nguyên nghĩa' },
  { id: 'translate', label: 'Dịch thuật', hint: 'Dịch chính xác theo cấu trúc' },
  { id: 'structure', label: 'Phân tích cấu trúc', hint: 'Mục tiêu, luận điểm, bằng chứng' },
  { id: 'extract_data', label: 'Trích xuất dữ liệu', hint: 'Số liệu & bảng cấu trúc' },
  { id: 'qa', label: 'Hỏi đáp trên nguồn', hint: 'Chỉ trả lời từ tài liệu' },
  { id: 'compare', label: 'So sánh nhiều tài liệu', hint: 'Chọn ≥ 2 tài liệu' },
];

export const DocumentStudioView: React.FC = () => {
  const {
    documents,
    projects,
    prefs,
    saveDocument,
    removeDocument,
    logHistory,
    notify,
    sendToModule,
    handoff,
    consumeHandoff,
    loadSampleWorkspace,
  } = useWorkspace();
  const { openSendModal } = useEcosystem();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editDocIdRef = useRef<string | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(documents[0]?.id ?? null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');

  const [activeTask, setActiveTask] = useState<DocTaskId>('summarize');
  const [instruction, setInstruction] = useState('');
  const [targetLang, setTargetLang] = useState('English');
  const [running, setRunning] = useState(false);
  const [tab, setTab] = useState<'analyses' | 'source'>('analyses');
  const [editText, setEditText] = useState('');

  const activeDoc = documents.find((d) => d.id === selectedId) ?? documents[0] ?? null;

  useEffect(() => {
    if (handoff && handoff.target === 'documents' && handoff.documentIds?.length) {
      setSelectedId(handoff.documentIds[0]);
      consumeHandoff();
    }
  }, [handoff, consumeHandoff]);

  useEffect(() => {
    if (activeDoc) {
      editDocIdRef.current = activeDoc.id;
      setEditText(activeDoc.extractedText);
    } else {
      editDocIdRef.current = null;
      setEditText('');
    }
  }, [activeDoc?.id]);

  // Keep autosave debounce for edited extracted text, guarded against doc switches
  useEffect(() => {
    if (!activeDoc || editDocIdRef.current !== activeDoc.id) return;
    if (editText === activeDoc.extractedText) return;
    const targetId = activeDoc.id;
    const snapshotDoc = activeDoc;
    const t = setTimeout(() => {
      if (editDocIdRef.current !== targetId) return;
      saveDocument({ ...snapshotDoc, extractedText: editText, updatedAt: Date.now() }).catch(() => {});
    }, 1000);
    return () => clearTimeout(t);
  }, [editText, activeDoc, saveDocument]);

  const processIncomingFiles = async (fileList: FileList | File[] | null) => {
    const incoming = fileList ? Array.from(fileList) : [];
    if (incoming.length === 0) return;

    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    let successCount = 0;
    try {
      for (const file of incoming) {
        if (controller.signal.aborted) break;
        try {
          const parsed = await parseUploadedFile(file);
          if (controller.signal.aborted) break;
          let extractedText = (parsed.extractedText ?? '').trim();
          let summary = '';
          let tags: string[] = [];

          if (parsed.requiresAiExtraction && parsed.base64Data) {
            notify('info', `Đang đọc và trích xuất "${parsed.name}" bằng AI...`);
            const aiRes = await aiExtractDocument(
              {
                filename: parsed.name,
                mimeType: parsed.mimeType,
                base64Data: parsed.base64Data,
                language: prefs.defaultLanguage,
              },
              controller.signal
            );
            extractedText = (aiRes.extractedText || aiRes.summary || '').trim();
            summary = (aiRes.summary || extractedText.slice(0, 220)).trim();
            tags = Array.isArray(aiRes.tags) && aiRes.tags.length > 0 ? aiRes.tags : ['Tài liệu'];
          } else {
            summary = extractedText.slice(0, 220).replace(/\s+/g, ' ').trim();
            tags = [parsed.name.split('.').pop()?.toUpperCase() || 'TXT'];
          }

          if (!extractedText) {
            extractedText = summary || `Tệp "${parsed.name}" chưa có văn bản trích xuất.`;
          }

          const now = Date.now();
          const doc: ForgeDocument = {
            id: uid('doc'),
            projectId: null,
            name: parsed.name,
            mimeType: parsed.mimeType,
            size: parsed.size,
            extractedText,
            summary,
            tags,
            sourceImageUrl: parsed.previewImageUrl,
            analyses: [],
            createdAt: now,
            updatedAt: now,
          };
          await saveDocument(doc);
          setSelectedId(doc.id);
          successCount += 1;
          await logHistory({
            module: 'documents',
            title: doc.name,
            targetId: doc.id,
            action: 'Tải lên tài liệu',
            summary: `Đã trích xuất ${extractedText.length.toLocaleString('vi-VN')} ký tự.`,
          });
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') {
            notify('info', 'Đã hủy đọc tệp.');
            break;
          }
          notify(
            'error',
            `Không thể xử lý "${file.name}": ${err instanceof Error ? err.message : 'Lỗi không xác định.'}`
          );
        }
      }
      if (successCount > 0) {
        notify(
          'success',
          successCount === 1
            ? 'Đã nạp và trích xuất xong tài liệu.'
            : `Đã nạp thành công ${successCount} tài liệu.`
        );
      }
    } finally {
      uploadAbortRef.current = null;
      setUploading(false);
    }
  };

  // Global Ctrl+V / Cmd+V image paste inside Document Studio
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const pastedImages = extractImagesFromClipboardData(e.clipboardData);
      if (pastedImages.length === 0) return;
      e.preventDefault();
      if (uploading) {
        notify('info', 'Đang xử lý tệp trước đó, vui lòng chờ giây lát.');
        return;
      }
      void processIncomingFiles(pastedImages);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const handlePasteImageClick = async () => {
    if (uploading) return;
    try {
      const images = await readImagesFromNavigatorClipboard();
      await processIncomingFiles(images);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : 'Không thể đọc ảnh từ clipboard.';
      notify(code === 'CLIPBOARD_EMPTY' ? 'warning' : 'info', msg);
    }
  };

  const handleSavePasted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    const now = Date.now();
    const doc: ForgeDocument = {
      id: uid('doc'),
      projectId: null,
      name: pasteTitle.trim() || `ghi-chu-${new Date().toLocaleDateString('vi-VN')}.txt`,
      mimeType: 'text/plain',
      size: new Blob([pasteText]).size,
      extractedText: pasteText.trim(),
      summary: pasteText.trim().slice(0, 200).replace(/\s+/g, ' '),
      tags: ['Văn bản dán'],
      analyses: [],
      createdAt: now,
      updatedAt: now,
    };
    await saveDocument(doc);
    setSelectedId(doc.id);
    setPasteOpen(false);
    setPasteTitle('');
    setPasteText('');
    notify('success', 'Đã lưu văn bản nguồn.');
  };

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const checkedDocs = documents.filter((d) => checkedIds.includes(d.id));

  const runAnalysis = async () => {
    if (!activeDoc) return;
    if (activeTask === 'qa' && !instruction.trim()) {
      notify('warning', 'Vui lòng nhập câu hỏi cần tra cứu trên tài liệu.');
      return;
    }

    const docsToAnalyze =
      activeTask === 'compare'
        ? checkedDocs
        : checkedDocs.length > 0
          ? checkedDocs
          : [activeDoc];

    if (activeTask === 'compare' && docsToAnalyze.length < 2) {
      notify('warning', 'Hãy đánh dấu ít nhất 2 tài liệu ở cột bên trái để so sánh.');
      return;
    }

    const validDocs = docsToAnalyze
      .map((d) => ({
        name: d.name,
        content: (d.extractedText || d.summary || '').trim(),
      }))
      .filter((d) => d.content.length > 0);

    if (validDocs.length === 0) {
      notify(
        'warning',
        'Tài liệu đang chọn chưa có văn bản trích xuất để tóm tắt. Hãy kiểm tra hoặc nhập bổ sung ở tab Văn bản nguồn.'
      );
      return;
    }

    setRunning(true);
    try {
      const res = await aiDocumentTask({
        task: activeTask,
        documents: validDocs.slice(0, 10),
        instruction: instruction.trim(),
        targetLanguage: targetLang,
      });

      const entry: DocumentAnalysis = {
        task: activeTask,
        title: res.title,
        content: res.content,
        table: res.table,
        citations: res.citations,
        createdAt: Date.now(),
      };
      const updated: ForgeDocument = {
        ...activeDoc,
        analyses: [entry, ...activeDoc.analyses],
        updatedAt: Date.now(),
      };
      await saveDocument(updated);
      setTab('analyses');
      await logHistory({
        module: 'documents',
        title: validDocs.length > 1 ? `Tổng hợp ${validDocs.length} tài liệu` : activeDoc.name,
        targetId: activeDoc.id,
        action: DOC_TASKS.find((t) => t.id === activeTask)?.label ?? 'Phân tích AI',
        summary: res.title,
      });
      notify(
        'success',
        validDocs.length > 1
          ? `Đã tổng hợp xong ${validDocs.length} tài liệu.`
          : 'Đã hoàn tất phân tích tài liệu.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi khi phân tích tài liệu.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left rail: upload & document list */}
      <aside className="lg:col-span-4 xl:col-span-3 space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void processIncomingFiles(e.dataTransfer.files);
          }}
          className={`p-5 rounded-xl border border-dashed text-center transition-colors bg-white dark:bg-[#131720] ${
            dragOver
              ? 'border-[#2563EB] dark:border-[#4F7CFF] bg-[#2563EB]/5'
              : 'border-slate-300 dark:border-white/15'
          }`}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-2.5 py-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#2563EB] dark:text-[#4F7CFF]" />
              <span className="text-xs text-slate-500">Đang chuẩn hóa & trích xuất nội dung...</span>
              <button
                type="button"
                onClick={() => uploadAbortRef.current?.abort()}
                className="px-3 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Hủy
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <Upload className="w-5 h-5 mx-auto text-[#2563EB] dark:text-[#4F7CFF]" />
              <div className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                Kéo thả tệp hoặc Ctrl+V dán ảnh
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PDF, DOCX, TXT, MD, CSV, PNG/JPG/WEBP/GIF
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90 whitespace-nowrap"
                >
                  Chọn tệp
                </button>
                <button
                  type="button"
                  onClick={handlePasteImageClick}
                  className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Dán ảnh
                </button>
                <button
                  type="button"
                  onClick={() => setPasteOpen((v) => !v)}
                  className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Dán chữ
                </button>
              </div>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md,.csv,.json,image/*"
            className="hidden"
            onChange={(e) => {
              void processIncomingFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {pasteOpen && (
          <form
            onSubmit={handleSavePasted}
            className="p-4 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-2.5"
          >
            <input
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Tên tài liệu (tùy chọn)"
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
            />
            <textarea
              required
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Dán nội dung tài liệu nguồn..."
              className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="px-3 py-1.5 text-xs text-slate-500"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white"
              >
                Lưu nguồn
              </button>
            </div>
          </form>
        )}

        <div className="rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-white/[0.08]">
            <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Tài liệu đã nạp ({documents.length})
            </span>
            {checkedIds.length > 0 && (
              <span className="text-[11px] text-[#2563EB] dark:text-[#7DA0FF] tabular-nums">
                Đã chọn {checkedIds.length}
              </span>
            )}
          </div>

          {documents.length === 0 ? (
            <div className="p-6 text-center space-y-2.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chưa có tài liệu nào. Tải tệp hoặc nạp mẫu thử ngay.
              </p>
              <button
                onClick={loadSampleWorkspace}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Nạp tài liệu mẫu
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-[32vh] lg:max-h-[55vh] overflow-y-auto">
              {documents.map((doc) => {
                const isSelected = activeDoc?.id === doc.id;
                const isChecked = checkedIds.includes(doc.id);
                return (
                  <div
                    key={doc.id}
                    className={`flex items-start gap-2.5 px-3.5 py-3 transition-colors ${
                      isSelected
                        ? 'bg-[#2563EB]/[0.07] dark:bg-[#4F7CFF]/[0.1]'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <button
                      onClick={() => toggleChecked(doc.id)}
                      className="mt-0.5 text-slate-400 hover:text-[#2563EB] dark:hover:text-[#7DA0FF] shrink-0"
                      title="Đánh dấu để so sánh nhiều tài liệu"
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-[#2563EB] dark:text-[#4F7CFF]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      onClick={() => setSelectedId(doc.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                        {doc.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {formatBytes(doc.size)} · {doc.analyses.length} phân tích
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Main workspace */}
      <section className="lg:col-span-8 xl:col-span-9 space-y-5 min-w-0">
        {!activeDoc ? (
          <div className="p-16 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] text-center space-y-3">
            <FileText className="w-8 h-8 mx-auto text-slate-400" />
            <h2 className="font-display text-lg font-semibold">Sẵn sàng xử lý tài liệu</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Tải lên PDF, DOCX, TXT hoặc ảnh để AI trích xuất cấu trúc, tóm tắt, đặt câu hỏi bám sát nguồn và chuyển tiếp trực tiếp sang Slide, Báo cáo hoặc Đề thi.
            </p>
          </div>
        ) : (
          <>
            {/* Active doc header & handoff bar */}
            <div className="p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-4">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                    {activeDoc.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatBytes(activeDoc.size)} · {activeDoc.extractedText.length.toLocaleString('vi-VN')} ký tự
                    {activeDoc.tags.length > 0 ? ` · ${activeDoc.tags.join(', ')}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={activeDoc.projectId ?? ''}
                    onChange={(e) =>
                      saveDocument({
                        ...activeDoc,
                        projectId: e.target.value || null,
                        updatedAt: Date.now(),
                      })
                    }
                    className="h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
                  >
                    <option value="">Chưa gắn dự án</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => exportTextFile(`${activeDoc.name}.txt`, activeDoc.extractedText)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    TXT
                  </button>
                  <button
                    onClick={async () => {
                      const deletedId = activeDoc.id;
                      await removeDocument(deletedId);
                      setCheckedIds((prev) => prev.filter((id) => id !== deletedId));
                      setSelectedId(null);
                      notify('info', 'Đã xóa tài liệu.');
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs text-rose-500 hover:bg-rose-500/10"
                    title="Xóa tài liệu"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {(activeDoc.summary || activeDoc.sourceImageUrl) && (
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  {activeDoc.sourceImageUrl && (
                    <img
                      src={activeDoc.sourceImageUrl}
                      alt={activeDoc.name}
                      referrerPolicy="no-referrer"
                      className="w-24 h-20 rounded-lg border border-slate-200 dark:border-white/10 object-cover shrink-0 bg-slate-50 dark:bg-[#0C0F14]"
                    />
                  )}
                  {activeDoc.summary && (
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                      {activeDoc.summary}
                    </p>
                  )}
                </div>
              )}

              {activeDoc.citations && activeDoc.citations.length > 0 && (
                <CitationsBlock citations={activeDoc.citations} compact />
              )}

              {/* Direct handoff actions */}
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/70 dark:border-white/[0.06]">
                <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
                  Đưa sang module khác:
                </span>
                <button
                  onClick={() =>
                    sendToModule({
                      target: 'slides',
                      documentIds: [activeDoc.id],
                      initialTitle: activeDoc.name.replace(/\.[^.]+$/, ''),
                      citations: activeDoc.citations,
                      sourcePacketId: activeDoc.sourcePacketId,
                    })
                  }
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] hover:bg-[#2563EB] hover:text-white transition-colors"
                >
                  <Presentation className="w-3.5 h-3.5" />
                  Slide Generator
                </button>
                <button
                  onClick={() =>
                    sendToModule({
                      target: 'reports',
                      documentIds: [activeDoc.id],
                      initialTitle: activeDoc.name.replace(/\.[^.]+$/, ''),
                      citations: activeDoc.citations,
                      sourcePacketId: activeDoc.sourcePacketId,
                    })
                  }
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] hover:bg-[#2563EB] hover:text-white transition-colors"
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  Report Builder
                </button>
                <button
                  onClick={() =>
                    sendToModule({
                      target: 'quizzes',
                      documentIds: [activeDoc.id],
                      initialTitle: activeDoc.name.replace(/\.[^.]+$/, ''),
                      citations: activeDoc.citations,
                      sourcePacketId: activeDoc.sourcePacketId,
                    })
                  }
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] hover:bg-[#2563EB] hover:text-white transition-colors"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  Quiz Maker
                </button>
                <button
                  onClick={() =>
                    sendToModule({
                      target: 'editor',
                      initialTitle: activeDoc.name.replace(/\.[^.]+$/, ''),
                      initialText: activeDoc.extractedText,
                    })
                  }
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] hover:bg-[#2563EB] hover:text-white transition-colors"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  AI Editor
                </button>
                <button
                  onClick={() => openSendModal(buildDocumentPayload(activeDoc))}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#2563EB]/40 dark:border-[#4F7CFF]/40 text-[#2563EB] dark:text-[#7DA0FF] bg-[#2563EB]/5 dark:bg-[#4F7CFF]/10 hover:bg-[#2563EB]/10 transition-colors ml-auto whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Gửi về NEXUS AI
                </button>
              </div>
            </div>

            {/* AI Task Runner */}
            <div className="p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-4">
              {checkedDocs.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#2563EB]/8 dark:bg-[#4F7CFF]/12 text-xs text-[#2563EB] dark:text-[#7DA0FF]">
                  <span>
                    Đang tích chọn {checkedDocs.length} tài liệu để tổng hợp / phân tích cùng lúc
                  </span>
                  <button
                    type="button"
                    onClick={() => setCheckedIds([])}
                    className="underline hover:opacity-80 whitespace-nowrap"
                  >
                    Bỏ chọn
                  </button>
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {DOC_TASKS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setActiveTask(t.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      activeTask === t.id
                        ? 'bg-[#2563EB] dark:bg-[#4F7CFF] text-white'
                        : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.1]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {activeTask === 'translate' && (
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm shrink-0"
                  >
                    <option value="English">Sang Tiếng Anh</option>
                    <option value="Tiếng Việt">Sang Tiếng Việt</option>
                    <option value="日本語">Sang Tiếng Nhật</option>
                    <option value="Français">Sang Tiếng Pháp</option>
                    <option value="中文">Sang Tiếng Trung</option>
                  </select>
                )}

                <input
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      runAnalysis();
                    }
                  }}
                  placeholder={
                    activeTask === 'qa'
                      ? 'Nhập câu hỏi muốn tra cứu trên tài liệu nguồn...'
                      : activeTask === 'compare'
                        ? 'Tiêu chí so sánh (tùy chọn). Đánh dấu ≥ 2 tài liệu ở cột trái.'
                        : 'Yêu cầu bổ sung (tùy chọn)...'
                  }
                  className="flex-1 h-10 px-3.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB] dark:focus:border-[#4F7CFF]"
                />

                <button
                  onClick={runAnalysis}
                  disabled={running}
                  className="h-10 px-5 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  {running ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Đang xử lý...
                    </>
                  ) : (
                    <>
                      Thực thi phân tích
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Tabs: Analyses / Editable Source Text */}
            <div className="rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
              <div className="flex items-center gap-1 px-4 pt-3 border-b border-slate-200 dark:border-white/[0.08]">
                <button
                  onClick={() => setTab('analyses')}
                  className={`px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                    tab === 'analyses'
                      ? 'border-[#2563EB] dark:border-[#4F7CFF] text-[#0F172A] dark:text-[#F1F5F9]'
                      : 'border-transparent text-slate-500 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  Kết quả phân tích ({activeDoc.analyses.length})
                </button>
                <button
                  onClick={() => setTab('source')}
                  className={`px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                    tab === 'source'
                      ? 'border-[#2563EB] dark:border-[#4F7CFF] text-[#0F172A] dark:text-[#F1F5F9]'
                      : 'border-transparent text-slate-500 hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  Văn bản nguồn (chỉnh sửa được)
                </button>
              </div>

              {tab === 'source' ? (
                <div className="p-5 space-y-3">
                  {activeDoc.sourceImageUrl && (
                    <img
                      src={activeDoc.sourceImageUrl}
                      alt={activeDoc.name}
                      referrerPolicy="no-referrer"
                      className="max-h-72 rounded-lg border border-slate-200 dark:border-white/10 object-contain"
                    />
                  )}
                  <textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={18}
                    className="w-full p-4 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm leading-relaxed font-sans focus:outline-none focus:border-[#2563EB]"
                  />
                  <p className="text-xs text-slate-400">
                    Mọi thay đổi văn bản nguồn được tự động lưu sau 1 giây.
                  </p>
                </div>
              ) : activeDoc.analyses.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Chọn một tác vụ phía trên và nhấn “Thực thi phân tích” để xem kết quả bám sát tài liệu.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-white/[0.08]">
                  {activeDoc.analyses.map((a, idx) => (
                    <article key={`${a.createdAt}_${idx}`} className="p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-medium text-[#2563EB] dark:text-[#7DA0FF]">
                            {DOC_TASKS.find((t) => t.id === a.task)?.label ?? a.task}
                          </div>
                          <h3 className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                            {a.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              sendToModule({
                                target: 'editor',
                                initialTitle: a.title,
                                initialText: a.content,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          >
                            Mở trong AI Editor
                          </button>
                          <button
                            onClick={() =>
                              exportTextFile(`${a.title}.md`, a.content, 'text/markdown;charset=utf-8')
                            }
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          >
                            Tải MD
                          </button>
                        </div>
                      </div>

                      <MarkdownView content={a.content} />

                      {a.table && a.table.headers.length > 0 && (
                        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
                          <div className="px-4 py-2 text-xs font-semibold bg-slate-100 dark:bg-white/[0.04] border-b border-slate-200 dark:border-white/10">
                            {a.table.title}
                          </div>
                          <table className="w-full text-sm border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-white/10">
                                {a.table.headers.map((h, hi) => (
                                  <th key={hi} className="px-4 py-2.5 text-left font-medium">
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                              {a.table.rows.map((row, ri) => (
                                <tr key={ri}>
                                  {a.table!.headers.map((_h, ci) => (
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

                      {a.citations && a.citations.length > 0 && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Nguồn tham chiếu: {a.citations.join(' · ')}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
