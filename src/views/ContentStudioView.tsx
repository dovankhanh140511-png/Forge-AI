import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, Loader2, PenLine, Square, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ContentKind, GeneratedContent } from '../types/forge';
import { aiStreamContent } from '../lib/aiClient';
import { uid } from '../lib/storage';
import { exportTextFile } from '../lib/exporters';
import { compactContextText, formatRelativeTime } from '../lib/fileParser';
import { MarkdownView } from '../components/MarkdownView';

const CONTENT_KINDS: Array<{ id: ContentKind; label: string }> = [
  { id: 'article', label: 'Bài viết' },
  { id: 'promo', label: 'Quảng bá' },
  { id: 'description', label: 'Mô tả' },
  { id: 'script', label: 'Kịch bản' },
  { id: 'email', label: 'Email' },
  { id: 'social', label: 'Mạng xã hội' },
  { id: 'grammar', label: 'Biên tập ngữ pháp' },
];

const TONES = [
  'Chuyên nghiệp & rõ ràng',
  'Thuyết phục & truyền cảm hứng',
  'Thân thiện & gần gũi',
  'Học thuật & chính xác',
  'Ngắn gọn & súc tích',
  'Sáng tạo & kể chuyện',
];

export const ContentStudioView: React.FC = () => {
  const {
    contents,
    documents,
    prefs,
    saveContent,
    removeContent,
    logHistory,
    notify,
    sendToModule,
  } = useWorkspace();

  const abortRef = useRef<AbortController | null>(null);
  const [kind, setKind] = useState<ContentKind>('article');
  const [tone, setTone] = useState(prefs.defaultTone || TONES[0]);
  const [language, setLanguage] = useState<'vi' | 'en'>(prefs.defaultLanguage);
  const [sourceDocId, setSourceDocId] = useState<string>('');
  const [prompt, setPrompt] = useState('');

  const [title, setTitle] = useState('');
  const [output, setOutput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [previewMode, setPreviewMode] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setOutput('');
    setPreviewMode(false);
    const draftTitle = title.trim() || prompt.trim().slice(0, 60);
    const rawSource = documents.find((d) => d.id === sourceDocId)?.extractedText ?? '';
    const sourceText = rawSource ? compactContextText(rawSource, 30000) : '';

    try {
      const fullText = await aiStreamContent(
        { kind, prompt: prompt.trim(), tone, language, sourceText },
        (delta) => setOutput((prev) => prev + delta),
        controller.signal
      );

      const now = Date.now();
      const id = uid('cnt');
      const record: GeneratedContent = {
        id,
        projectId: null,
        title: draftTitle,
        kind,
        tone,
        language,
        prompt: prompt.trim(),
        content: fullText,
        tags: [CONTENT_KINDS.find((k) => k.id === kind)?.label ?? kind],
        createdAt: now,
        updatedAt: now,
      };
      await saveContent(record);
      setActiveId(id);
      setTitle(draftTitle);
      setPreviewMode(true);
      await logHistory({
        module: 'content',
        title: draftTitle,
        targetId: id,
        action: `Content Studio · ${record.tags[0]}`,
        summary: `Giọng văn: ${tone}`,
      });
      notify('success', 'Đã hoàn tất và lưu nội dung vào thư viện.');
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        notify('info', 'Đã dừng tạo nội dung.');
      } else {
        notify('error', err instanceof Error ? err.message : 'Lỗi khi tạo nội dung.');
      }
    } finally {
      setStreaming(false);
    }
  };

  const handleSaveCurrent = async () => {
    if (!output.trim()) return;
    const now = Date.now();
    const existing = contents.find((c) => c.id === activeId);
    const id = existing?.id ?? uid('cnt');
    await saveContent({
      id,
      projectId: existing?.projectId ?? null,
      title: title.trim() || 'Nội dung mới',
      kind,
      tone,
      language,
      prompt,
      content: output,
      tags: existing?.tags ?? [CONTENT_KINDS.find((k) => k.id === kind)?.label ?? kind],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    setActiveId(id);
    notify('success', 'Đã lưu thay đổi nội dung.');
  };

  return (
    <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left config panel */}
      <form
        onSubmit={handleGenerate}
        className="lg:col-span-4 p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-4"
      >
        <div>
          <h2 className="font-display text-base font-semibold">Cấu hình nội dung</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Nội dung được sinh trực tiếp theo thời gian thực (streaming).
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CONTENT_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKind(k.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                kind === k.id
                  ? 'bg-[#2563EB] dark:bg-[#4F7CFF] text-white'
                  : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-500">Tiêu đề lưu</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Email giới thiệu hội thảo tháng 5"
            className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-500">Giọng văn</label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-500">Ngôn ngữ</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'vi' | 'en')}
              className="w-full h-9 px-2 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        {documents.length > 0 && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-500">Tài liệu tham chiếu (tùy chọn)</label>
            <select
              value={sourceDocId}
              onChange={(e) => setSourceDocId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
            >
              <option value="">Không gắn tài liệu</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-500">Yêu cầu / Dàn ý / Đoạn văn cần biên tập</label>
          <textarea
            required
            rows={5}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Mô tả mục tiêu, đối tượng người đọc, các ý bắt buộc cần có..."
            className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        <div className="flex gap-2">
          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="flex-1 h-10 rounded-lg text-sm font-medium bg-rose-600 text-white flex items-center justify-center gap-2"
            >
              <Square className="w-3.5 h-3.5" />
              Dừng tạo
            </button>
          ) : (
            <button
              type="submit"
              className="flex-1 h-10 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90"
            >
              Tạo nội dung
            </button>
          )}
        </div>

        {/* Saved library */}
        {contents.length > 0 && (
          <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.06] space-y-2">
            <div className="text-xs font-semibold text-slate-500">Đã lưu gần đây ({contents.length})</div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {contents.slice(0, 12).map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                    c.id === activeId
                      ? 'bg-[#2563EB]/10 dark:bg-[#4F7CFF]/15'
                      : 'hover:bg-slate-100 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(c.id);
                      setTitle(c.title);
                      setOutput(c.content);
                      setKind(c.kind);
                      setTone(c.tone);
                      setLanguage(c.language);
                      setPrompt(c.prompt);
                      setPreviewMode(true);
                    }}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="font-medium truncate">{c.title}</div>
                    <div className="text-[11px] text-slate-400">{formatRelativeTime(c.updatedAt)}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeContent(c.id)}
                    className="p-1 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Right output workspace */}
      <section className="lg:col-span-8 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] overflow-hidden min-w-0">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPreviewMode(true)}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                previewMode ? 'bg-slate-200/80 dark:bg-white/10' : 'text-slate-500'
              }`}
            >
              Xem đẹp
            </button>
            <button
              onClick={() => setPreviewMode(false)}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                !previewMode ? 'bg-slate-200/80 dark:bg-white/10' : 'text-slate-500'
              }`}
            >
              Chỉnh sửa Markdown
            </button>
            {streaming && (
              <span className="ml-2 text-xs text-[#2563EB] dark:text-[#7DA0FF] flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Đang viết...
              </span>
            )}
          </div>

          {output && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={handleSaveCurrent}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Lưu
              </button>
              <button
                onClick={() =>
                  sendToModule({
                    target: 'editor',
                    initialTitle: title || 'Bản thảo từ Content Studio',
                    initialText: output,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center gap-1"
              >
                <PenLine className="w-3 h-3" />
                AI Editor
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(output);
                  notify('success', 'Đã sao chép nội dung.');
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                title="Sao chép"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() =>
                  exportTextFile(`${title || 'content'}.md`, output, 'text/markdown;charset=utf-8')
                }
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                MD
              </button>
            </div>
          )}
        </div>

        <div className="p-6 min-h-[500px]">
          {!output && !streaming ? (
            <div className="h-[420px] flex flex-col items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400">
              Chọn thể loại nội dung, nhập mô tả ở cột trái và nhấn “Tạo nội dung” để AI soạn thảo trực tiếp.
            </div>
          ) : previewMode ? (
            <MarkdownView content={output} />
          ) : (
            <textarea
              value={output}
              onChange={(e) => setOutput(e.target.value)}
              rows={22}
              className="w-full h-full min-h-[460px] bg-transparent text-[15px] leading-relaxed focus:outline-none resize-y"
            />
          )}
        </div>
      </section>
    </div>
  );
};
