import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  History,
  Loader2,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { aiEditorAction } from '../lib/aiClient';
import { uid } from '../lib/storage';
import { exportTextFile } from '../lib/exporters';
import { compactContextText, formatRelativeTime } from '../lib/fileParser';
import { MarkdownView } from '../components/MarkdownView';

type EditorActionId =
  | 'rewrite'
  | 'shorten'
  | 'expand'
  | 'tone'
  | 'fix_grammar'
  | 'to_list'
  | 'to_table'
  | 'explain'
  | 'translate';

const EDITOR_ACTIONS: Array<{ id: EditorActionId; label: string }> = [
  { id: 'rewrite', label: 'Viết lại' },
  { id: 'shorten', label: 'Rút gọn' },
  { id: 'expand', label: 'Mở rộng' },
  { id: 'fix_grammar', label: 'Sửa lỗi' },
  { id: 'tone', label: 'Đổi giọng văn' },
  { id: 'to_list', label: 'Thành danh sách' },
  { id: 'to_table', label: 'Thành bảng' },
  { id: 'explain', label: 'Giải thích' },
  { id: 'translate', label: 'Dịch' },
];

export const AiEditorView: React.FC = () => {
  const {
    editorDrafts,
    versions,
    saveEditorDraft,
    removeEditorDraft,
    saveVersion,
    logHistory,
    notify,
    handoff,
    consumeHandoff,
  } = useWorkspace();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const draftIdRef = useRef<string>('');
  const [draftId, setDraftId] = useState<string>('');
  const [title, setTitle] = useState('Bản thảo chưa đặt tên');
  const [content, setContent] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  // Selection & proposed transformation
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number; text: string } | null>(null);
  const [toneParam, setToneParam] = useState('Chuyên nghiệp & súc tích');
  const [translateLang, setTranslateLang] = useState('English');
  const [busyAction, setBusyAction] = useState<EditorActionId | null>(null);
  const [proposal, setProposal] = useState<{
    actionLabel: string;
    result: string;
    start: number;
    end: number;
    usedFullText: boolean;
  } | null>(null);

  const [showVersions, setShowVersions] = useState(false);

  // Initialize from handoff or latest draft
  useEffect(() => {
    if (handoff && handoff.target === 'editor') {
      const id = uid('draft');
      setDraftId(id);
      setTitle(handoff.initialTitle || 'Bản thảo từ module khác');
      setContent(handoff.initialText || '');
      setUndoStack([]);
      setRedoStack([]);
      saveEditorDraft({
        id,
        projectId: null,
        title: handoff.initialTitle || 'Bản thảo từ module khác',
        content: handoff.initialText || '',
        updatedAt: Date.now(),
      });
      consumeHandoff();
      return;
    }

    if (!draftId) {
      if (editorDrafts.length > 0) {
        const latest = editorDrafts[0];
        setDraftId(latest.id);
        setTitle(latest.title);
        setContent(latest.content);
      } else {
        setDraftId(uid('draft'));
      }
    }
  }, [handoff, consumeHandoff, draftId, editorDrafts, saveEditorDraft]);

  useEffect(() => {
    draftIdRef.current = draftId;
  }, [draftId]);

  // Autosave draft after 1s idle, guarded against rapid draft switching
  useEffect(() => {
    if (!draftId || (!content.trim() && title === 'Bản thảo chưa đặt tên')) return;
    const currentId = draftId;
    const t = setTimeout(() => {
      if (draftIdRef.current !== currentId) return;
      saveEditorDraft({ id: currentId, projectId: null, title, content, updatedAt: Date.now() }).catch(() => {});
    }, 1000);
    return () => clearTimeout(t);
  }, [draftId, title, content, saveEditorDraft]);

  const commitChange = (nextContent: string) => {
    setUndoStack((prev) => [...prev.slice(-39), content]);
    setRedoStack([]);
    setContent(nextContent);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, content]);
    setContent(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, content]);
    setContent(next);
  };

  const captureSelection = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (end > start) {
      setSelectionRange({ start, end, text: content.slice(start, end) });
    } else {
      setSelectionRange(null);
    }
  };

  const runAction = async (action: EditorActionId) => {
    const hasSel = selectionRange && selectionRange.text.trim().length > 0;
    const targetText = hasSel ? selectionRange.text : content.trim();
    if (!targetText) {
      notify('warning', 'Hãy nhập hoặc bôi đen đoạn văn bản cần chỉnh sửa.');
      return;
    }

    setBusyAction(action);
    try {
      const parameter = action === 'tone' ? toneParam : action === 'translate' ? translateLang : undefined;
      const { result } = await aiEditorAction({
        action,
        selectedText: compactContextText(targetText, 50000),
        parameter,
      });
      const label = EDITOR_ACTIONS.find((a) => a.id === action)?.label ?? action;
      setProposal({
        actionLabel: label,
        result,
        start: hasSel ? selectionRange.start : 0,
        end: hasSel ? selectionRange.end : content.length,
        usedFullText: !hasSel,
      });
      await logHistory({
        module: 'editor',
        title,
        targetId: draftId,
        action: `AI Editor · ${label}`,
        summary: `Đã tạo đề xuất (${result.length.toLocaleString('vi-VN')} ký tự).`,
      });
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi khi xử lý văn bản.');
    } finally {
      setBusyAction(null);
    }
  };

  const applyProposal = (mode: 'replace' | 'insert') => {
    if (!proposal) return;
    if (mode === 'replace') {
      const next = proposal.usedFullText
        ? proposal.result
        : `${content.slice(0, proposal.start)}${proposal.result}${content.slice(proposal.end)}`;
      commitChange(next);
    } else {
      const next = `${content.trimEnd()}\n\n${proposal.result}`;
      commitChange(next);
    }
    setProposal(null);
    setSelectionRange(null);
    notify('success', 'Đã áp dụng thay đổi (có thể Undo bất kỳ lúc nào).');
  };

  const handleSaveSnapshot = async () => {
    if (!content.trim()) {
      notify('warning', 'Bản thảo trống, chưa có nội dung để lưu phiên bản.');
      return;
    }
    await saveEditorDraft({ id: draftId, projectId: null, title, content, updatedAt: Date.now() });
    await saveVersion({
      targetId: draftId,
      targetType: 'editor',
      label: `Phiên bản ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
      content,
    });
    notify('success', 'Đã lưu phiên bản vào lịch sử.');
  };

  const startNewDraft = () => {
    setDraftId(uid('draft'));
    setTitle('Bản thảo mới');
    setContent('');
    setUndoStack([]);
    setRedoStack([]);
    setProposal(null);
  };

  const draftVersions = versions.filter((v) => v.targetId === draftId);
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Drafts rail */}
      <aside className="lg:col-span-3 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-white/[0.08]">
          <span className="text-xs font-semibold">Bản thảo ({editorDrafts.length})</span>
          <button
            onClick={startNewDraft}
            className="flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-[#7DA0FF]"
          >
            <Plus className="w-3.5 h-3.5" />
            Mới
          </button>
        </div>
        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-[32vh] lg:max-h-[60vh] overflow-y-auto">
          {editorDrafts.length === 0 ? (
            <div className="p-5 text-xs text-slate-500 text-center">
              Các bản thảo của bạn sẽ tự động lưu tại đây.
            </div>
          ) : (
            editorDrafts.map((d) => (
              <div
                key={d.id}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors ${
                  d.id === draftId
                    ? 'bg-[#2563EB]/[0.08] dark:bg-[#4F7CFF]/[0.12]'
                    : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                }`}
              >
                <button
                  onClick={() => {
                    setDraftId(d.id);
                    setTitle(d.title);
                    setContent(d.content);
                    setUndoStack([]);
                    setRedoStack([]);
                    setProposal(null);
                  }}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="text-sm font-medium truncate">{d.title}</div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {formatRelativeTime(d.updatedAt)}
                  </div>
                </button>
                <button
                  onClick={async () => {
                    await removeEditorDraft(d.id);
                    if (d.id === draftId) startNewDraft();
                  }}
                  className="p-1 text-slate-400 hover:text-rose-500"
                  title="Xóa bản thảo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Editor Canvas */}
      <section className="lg:col-span-9 space-y-4 min-w-0">
        {/* Top toolbar */}
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="flex-1 min-w-[180px] bg-transparent font-display text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo"
              className="p-2 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-35 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              className="p-2 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-35 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleSaveSnapshot}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              <Save className="w-3.5 h-3.5" />
              Lưu phiên bản
            </button>
            <button
              onClick={() => setShowVersions((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                showVersions
                  ? 'border-[#2563EB] text-[#2563EB] dark:border-[#4F7CFF] dark:text-[#7DA0FF]'
                  : 'border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Lịch sử ({draftVersions.length})
            </button>
            <button
              onClick={() => exportTextFile(`${title}.md`, content, 'text/markdown;charset=utf-8')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất MD
            </button>
          </div>
        </div>

        {/* AI Transformation Bar */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {selectionRange
                ? `Đang chọn ${selectionRange.text.length.toLocaleString('vi-VN')} ký tự — thao tác AI sẽ áp dụng trên vùng chọn.`
                : 'Bôi đen một đoạn văn bản hoặc bấm trực tiếp để áp dụng cho toàn bộ bài viết.'}
            </span>
            <div className="flex items-center gap-2">
              <select
                value={toneParam}
                onChange={(e) => setToneParam(e.target.value)}
                className="h-7 px-2 rounded-md bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
              >
                <option>Chuyên nghiệp & súc tích</option>
                <option>Học thuật & chuẩn mực</option>
                <option>Thân thiện & gần gũi</option>
                <option>Thuyết phục & mạnh mẽ</option>
              </select>
              <select
                value={translateLang}
                onChange={(e) => setTranslateLang(e.target.value)}
                className="h-7 px-2 rounded-md bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
              >
                <option>English</option>
                <option>Tiếng Việt</option>
                <option>日本語</option>
                <option>Français</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {EDITOR_ACTIONS.map((a) => (
              <button
                key={a.id}
                onClick={() => runAction(a.id)}
                disabled={busyAction !== null}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] text-[#0F172A] dark:text-[#E2E8F0] hover:bg-[#2563EB] hover:text-white transition-colors disabled:opacity-50"
              >
                {busyAction === a.id && <Loader2 className="w-3 h-3 animate-spin" />}
                {a.label}
              </button>
            ))}
          </div>
        </div>

        {/* Proposed AI Diff Card */}
        {proposal && (
          <div className="p-5 rounded-xl bg-white dark:bg-[#171C28] border border-[#2563EB]/50 dark:border-[#4F7CFF]/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#2563EB] dark:text-[#7DA0FF]">
                Đề xuất: {proposal.actionLabel}
              </div>
              <button
                onClick={() => setProposal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-3.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/[0.08]">
              <MarkdownView content={proposal.result} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => applyProposal('replace')}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white"
              >
                <Check className="w-3.5 h-3.5" />
                Áp dụng thay thế
              </button>
              <button
                onClick={() => applyProposal('insert')}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Chèn xuống cuối
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(proposal.result);
                  notify('success', 'Đã sao chép kết quả.');
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                <Copy className="w-3.5 h-3.5" />
                Sao chép
              </button>
            </div>
          </div>
        )}

        {/* Version History Panel */}
        {showVersions && (
          <div className="p-4 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-2.5">
            <h3 className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Lịch sử phiên bản đã lưu
            </h3>
            {draftVersions.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có phiên bản nào được chụp lại cho bản thảo này.</p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-56 overflow-y-auto">
                {draftVersions.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-medium">{v.label}</div>
                      <div className="text-[11px] text-slate-400 truncate max-w-md">
                        {v.content.slice(0, 90)}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        commitChange(v.content);
                        notify('info', `Đã khôi phục ${v.label}.`);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Khôi phục
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Main Editor Area */}
        <div className="rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 dark:border-white/[0.08]">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPreviewMode(false)}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  !previewMode
                    ? 'bg-slate-200/80 dark:bg-white/10 text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'text-slate-500'
                }`}
              >
                Soạn thảo
              </button>
              <button
                onClick={() => setPreviewMode(true)}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  previewMode
                    ? 'bg-slate-200/80 dark:bg-white/10 text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'text-slate-500'
                }`}
              >
                Xem trước Markdown
              </button>
            </div>
            <div className="text-xs text-slate-400 tabular-nums">
              {wordCount} từ · {content.length.toLocaleString('vi-VN')} ký tự
            </div>
          </div>

          {previewMode ? (
            <div className="p-6 min-h-[420px]">
              {content.trim() ? (
                <MarkdownView content={content} />
              ) : (
                <p className="text-sm text-slate-400">Chưa có nội dung để xem trước.</p>
              )}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
              }}
              onSelect={captureSelection}
              onMouseUp={captureSelection}
              onKeyUp={captureSelection}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                  if (undoStack.length > 0) {
                    e.preventDefault();
                    handleUndo();
                  }
                } else if (
                  ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'z') ||
                  ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y')
                ) {
                  if (redoStack.length > 0) {
                    e.preventDefault();
                    handleRedo();
                  }
                }
              }}
              placeholder="Bắt đầu viết hoặc dán nội dung vào đây. Bôi đen bất kỳ đoạn nào để dùng thanh công cụ AI phía trên..."
              className="w-full min-h-[440px] p-6 bg-transparent text-[15px] leading-relaxed text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-slate-400 focus:outline-none resize-y"
            />
          )}
        </div>
      </section>
    </div>
  );
};
