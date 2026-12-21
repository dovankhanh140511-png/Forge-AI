import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  FileCode2,
  ImagePlus,
  Loader2,
  Maximize2,
  Plus,
  Printer,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useEcosystem } from '../context/EcosystemContext';
import {
  Citation,
  Presentation,
  SlideItem,
  SlideLayout,
  SlideOutlineItem,
  SlideVisualType,
} from '../types/forge';
import { aiSlideDeck, aiSlideOutline } from '../lib/aiClient';
import { SLIDE_THEMES, getSlideTheme } from '../lib/themes';
import { uid } from '../lib/storage';
import { exportPresentationHtml, exportPresentationPptx } from '../lib/exporters';
import {
  buildPresentationPayload,
  collectCitations,
  formatCitationsForPrompt,
} from '../lib/ecosystem';
import { SlideCanvas } from '../components/SlideCanvas';
import { CitationsBlock } from '../components/CitationsBlock';
import {
  compactContextText,
  extractImagesFromClipboardData,
  isImageFile,
  normalizeImageFile,
  readImagesFromNavigatorClipboard,
} from '../lib/fileParser';

const LAYOUT_OPTIONS: Array<{ id: SlideLayout; label: string }> = [
  { id: 'title', label: 'Trang bìa' },
  { id: 'bullets', label: 'Gạch đầu dòng' },
  { id: 'visual-right', label: 'Chữ + Minh họa' },
  { id: 'two-column', label: '2 cột so sánh' },
  { id: 'metrics', label: 'Chỉ số nổi bật' },
  { id: 'timeline', label: 'Lộ trình / Bước' },
  { id: 'quote', label: 'Trích dẫn' },
  { id: 'closing', label: 'Kết thúc / CTA' },
];

export const SlideGeneratorView: React.FC = () => {
  const {
    presentations,
    documents,
    prefs,
    savePresentation,
    removePresentation,
    logHistory,
    notify,
    handoff,
    consumeHandoff,
  } = useWorkspace();
  const { openSendModal } = useEcosystem();

  const imgInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<'create' | 'outline' | 'edit'>(
    presentations.length > 0 ? 'edit' : 'create'
  );
  const [activeDeckId, setActiveDeckId] = useState<string | null>(presentations[0]?.id ?? null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  // Generator form state
  const [topic, setTopic] = useState('');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [pendingCitations, setPendingCitations] = useState<Citation[]>([]);
  const [pendingPacketId, setPendingPacketId] = useState<string | undefined>(undefined);
  const [slideCount, setSlideCount] = useState(7);
  const [audience, setAudience] = useState('Chuyên viên / Nhà quản lý');
  const [style, setStyle] = useState('Hiện đại, tối giản, giàu cấu trúc');
  const [purpose, setPurpose] = useState('Trình bày phân tích & đề xuất hành động');
  const [language, setLanguage] = useState<'vi' | 'en'>(prefs.defaultLanguage);

  const [outlineTitle, setOutlineTitle] = useState('');
  const [outline, setOutline] = useState<SlideOutlineItem[]>([]);
  const [loadingOutline, setLoadingOutline] = useState(false);
  const [loadingDeck, setLoadingDeck] = useState(false);
  const [exportingPptx, setExportingPptx] = useState(false);

  const [fullscreen, setFullscreen] = useState(false);
  const [showNotesInFs, setShowNotesInFs] = useState(false);
  const [processingSlideImage, setProcessingSlideImage] = useState(false);

  const activeDeck = presentations.find((p) => p.id === activeDeckId) ?? presentations[0] ?? null;
  const activeSlide = activeDeck?.slides[activeSlideIdx] ?? activeDeck?.slides[0] ?? null;

  useEffect(() => {
    if (handoff && handoff.target === 'slides') {
      if (handoff.initialTitle) setTopic(handoff.initialTitle);
      if (handoff.documentIds?.length) setSelectedDocIds(handoff.documentIds);
      setPendingCitations(handoff.citations ?? []);
      setPendingPacketId(handoff.sourcePacketId);
      setMode('create');
      consumeHandoff();
    }
  }, [handoff, consumeHandoff]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (!activeDeck) return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setActiveSlideIdx((i) => Math.min(activeDeck.slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setActiveSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Escape') {
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, activeDeck]);

  const getMergedCitations = () => collectCitations(pendingCitations, documents, selectedDocIds);

  const getSourceText = () =>
    compactContextText(
      documents
        .filter((d) => selectedDocIds.includes(d.id))
        .map((d) => `--- ${d.name} ---\n${d.extractedText}`)
        .join('\n\n') + formatCitationsForPrompt(getMergedCitations()),
      60000
    );

  const handleGenerateOutline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoadingOutline(true);
    try {
      const res = await aiSlideOutline({
        topic: topic.trim(),
        sourceText: getSourceText(),
        slideCount,
        audience,
        style,
        purpose,
        language,
      });
      setOutlineTitle(res.deckTitle || topic.trim());
      setOutline(res.outline);
      setMode('outline');
      notify('success', `Đã lập dàn ý ${res.outline.length} slide. Bạn có thể sửa trước khi tạo deck.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi khi lập dàn ý slide.');
    } finally {
      setLoadingOutline(false);
    }
  };

  const handleGenerateDeck = async () => {
    if (outline.length === 0) return;
    setLoadingDeck(true);
    try {
      const res = await aiSlideDeck({
        topic: topic.trim() || outlineTitle,
        deckTitle: outlineTitle,
        sourceText: getSourceText(),
        audience,
        style,
        purpose,
        language,
        outline,
      });
      const now = Date.now();
      const deck: Presentation = {
        id: uid('pres'),
        projectId: null,
        title: res.title || outlineTitle || topic.trim(),
        topic: topic.trim(),
        audience,
        style,
        purpose,
        language,
        themeId: prefs.theme === 'dark' ? 'obsidian-cobalt' : 'editorial-paper',
        accentColor: prefs.theme === 'dark' ? '#4F7CFF' : '#2563EB',
        fontSizeScale: 1,
        sourceDocumentIds: selectedDocIds,
        citations: getMergedCitations(),
        sourcePacketId: pendingPacketId,
        slides: res.slides.map((s) => ({ ...s, id: uid('sl') })),
        createdAt: now,
        updatedAt: now,
      };
      await savePresentation(deck);
      setPendingCitations([]);
      setPendingPacketId(undefined);
      setActiveDeckId(deck.id);
      setActiveSlideIdx(0);
      setMode('edit');
      await logHistory({
        module: 'slides',
        title: deck.title,
        targetId: deck.id,
        action: 'Tạo bộ slide',
        summary: `Đã tạo ${deck.slides.length} slide 16:9 có thể chỉnh sửa.`,
      });
      notify('success', `Đã tạo thành công bộ slide "${deck.title}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi khi sinh bộ slide.');
    } finally {
      setLoadingDeck(false);
    }
  };

  const updateDeck = async (patch: Partial<Presentation>) => {
    if (!activeDeck) return;
    await savePresentation({ ...activeDeck, ...patch, updatedAt: Date.now() });
  };

  const updateSlide = async (idx: number, patch: Partial<SlideItem>) => {
    if (!activeDeck) return;
    const nextSlides = activeDeck.slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    await updateDeck({ slides: nextSlides });
  };

  const addSlide = async () => {
    if (!activeDeck) return;
    const newSlide: SlideItem = {
      id: uid('sl'),
      layout: 'bullets',
      title: 'Slide mới',
      bullets: ['Ý chính thứ nhất', 'Ý chính thứ hai', 'Ý chính thứ ba'],
      speakerNotes: '',
      visualType: 'none',
    };
    const next = [...activeDeck.slides];
    next.splice(activeSlideIdx + 1, 0, newSlide);
    await updateDeck({ slides: next });
    setActiveSlideIdx(activeSlideIdx + 1);
  };

  const duplicateSlide = async (idx: number) => {
    if (!activeDeck) return;
    const copy: SlideItem = { ...activeDeck.slides[idx], id: uid('sl'), title: `${activeDeck.slides[idx].title} (Bản sao)` };
    const next = [...activeDeck.slides];
    next.splice(idx + 1, 0, copy);
    await updateDeck({ slides: next });
    setActiveSlideIdx(idx + 1);
  };

  const deleteSlide = async (idx: number) => {
    if (!activeDeck || activeDeck.slides.length <= 1) {
      notify('warning', 'Bộ slide cần tối thiểu 1 trang.');
      return;
    }
    const next = activeDeck.slides.filter((_s, i) => i !== idx);
    await updateDeck({ slides: next });
    setActiveSlideIdx(Math.max(0, Math.min(idx, next.length - 1)));
  };

  const moveSlide = async (idx: number, dir: -1 | 1) => {
    if (!activeDeck) return;
    const target = idx + dir;
    if (target < 0 || target >= activeDeck.slides.length) return;
    const next = [...activeDeck.slides];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    await updateDeck({ slides: next });
    setActiveSlideIdx(target);
  };

  const applySlideImageFile = async (file: File) => {
    if (!activeSlide || processingSlideImage) return;
    if (!isImageFile(file)) {
      notify('error', 'Tệp không phải hình ảnh hợp lệ. Vui lòng chọn hoặc dán ảnh PNG, JPG, WEBP, GIF hoặc BMP.');
      return;
    }
    setProcessingSlideImage(true);
    try {
      const normalized = await normalizeImageFile(file, {
        maxDimension: 1600,
        maxBytes: 1.5 * 1024 * 1024,
      });
      await updateSlide(activeSlideIdx, { visualType: 'image', imageUrl: normalized.dataUrl });
      notify('success', 'Đã chèn hình ảnh vào slide.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Không thể xử lý hình ảnh đã chọn.');
    } finally {
      setProcessingSlideImage(false);
    }
  };

  useEffect(() => {
    if (mode !== 'edit' || !activeSlide) return;
    const onPaste = (e: ClipboardEvent) => {
      const pastedImages = extractImagesFromClipboardData(e.clipboardData);
      if (pastedImages.length === 0) return;
      e.preventDefault();
      void applySlideImageFile(pastedImages[0]);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const handleUploadSlideImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await applySlideImageFile(file);
  };

  const handlePasteSlideImageClick = async () => {
    if (!activeSlide || processingSlideImage) return;
    try {
      const images = await readImagesFromNavigatorClipboard();
      if (images[0]) {
        await applySlideImageFile(images[0]);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : 'Không thể đọc ảnh từ clipboard.';
      notify(code === 'CLIPBOARD_EMPTY' ? 'warning' : 'info', msg);
    }
  };

  const handleExportPptx = async () => {
    if (!activeDeck) return;
    setExportingPptx(true);
    try {
      await exportPresentationPptx(activeDeck);
      notify('success', `Đã xuất "${activeDeck.title}.pptx" có thể chỉnh sửa.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi xuất tệp PPTX.');
    } finally {
      setExportingPptx(false);
    }
  };

  const handlePrintPdf = () => {
    if (!activeDeck) return;
    document.body.classList.add('print-slides');
    notify('info', 'Trong hộp thoại in, chọn "Lưu dưới dạng PDF" với khổ ngang (Landscape).');
    setTimeout(() => {
      window.print();
      setTimeout(() => document.body.classList.remove('print-slides'), 500);
    }, 150);
  };

  const theme = activeDeck ? getSlideTheme(activeDeck.themeId) : SLIDE_THEMES[0];

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Top Bar Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
            <button
              onClick={() => setMode('create')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                mode === 'create'
                  ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Tạo mới
            </button>
            {outline.length > 0 && (
              <button
                onClick={() => setMode('outline')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                  mode === 'outline'
                    ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Dàn ý ({outline.length})
              </button>
            )}
            <button
              onClick={() => setMode('edit')}
              disabled={!activeDeck}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap disabled:opacity-40 ${
                mode === 'edit'
                  ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Trình chỉnh sửa
            </button>
          </div>

          {presentations.length > 0 && mode === 'edit' && (
            <select
              value={activeDeck?.id ?? ''}
              onChange={(e) => {
                setActiveDeckId(e.target.value);
                setActiveSlideIdx(0);
              }}
              className="h-9 px-3 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-xs font-medium max-w-[240px]"
            >
              {presentations.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.slides.length} slide)
                </option>
              ))}
            </select>
          )}
        </div>

        {mode === 'edit' && activeDeck && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFullscreen(true)}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center gap-1.5"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Trình chiếu
            </button>
            <button
              onClick={() => {
                exportPresentationHtml(activeDeck);
                notify('success', 'Đã xuất bài thuyết trình HTML 16:9.');
              }}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center gap-1.5"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              HTML 16:9
            </button>
            <button
              onClick={handlePrintPdf}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>
            <button
              onClick={() => openSendModal(buildPresentationPayload(activeDeck))}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-[#2563EB]/40 dark:border-[#4F7CFF]/40 text-[#2563EB] dark:text-[#7DA0FF] bg-[#2563EB]/5 dark:bg-[#4F7CFF]/10 hover:bg-[#2563EB]/10 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Gửi về NEXUS AI
            </button>
            <button
              onClick={handleExportPptx}
              disabled={exportingPptx}
              className="h-9 px-3.5 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90 flex items-center gap-1.5 disabled:opacity-60"
            >
              {exportingPptx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Xuất PPTX
            </button>
          </div>
        )}
      </div>

      {/* CREATE MODE */}
      {mode === 'create' && (
        <form
          onSubmit={handleGenerateOutline}
          className="max-w-3xl mx-auto p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-5 no-print"
        >
          <div>
            <h2 className="font-display text-lg font-semibold">Khởi tạo bài thuyết trình mới</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Bước 1: AI lập dàn ý để bạn duyệt và điều chỉnh trước khi sinh toàn bộ slide 16:9.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Chủ đề thuyết trình</label>
            <input
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ví dụ: Chiến lược ứng dụng AI trong đào tạo nội bộ 2026"
              className="w-full h-11 px-3.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Số lượng slide</label>
              <input
                type="number"
                min={3}
                max={20}
                value={slideCount}
                onChange={(e) => setSlideCount(Math.max(3, Math.min(20, Number(e.target.value) || 7)))}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Ngôn ngữ slide</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'vi' | 'en')}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
              >
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Đối tượng người xem</label>
              <input
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Phong cách thiết kế</label>
              <input
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Mục đích trình bày</label>
            <input
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
            />
          </div>

          {documents.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Tài liệu nguồn đính kèm (tùy chọn — giúp AI bám sát số liệu thật)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                {documents.map((d) => {
                  const checked = selectedDocIds.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#2563EB] dark:border-[#4F7CFF] bg-[#2563EB]/5'
                          : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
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

          {getMergedCitations().length > 0 && (
            <CitationsBlock
              citations={getMergedCitations()}
              title="Trích dẫn gốc sẽ được bảo toàn trong bộ slide"
              compact
            />
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={loadingOutline}
              className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90 flex items-center gap-2 disabled:opacity-60"
            >
              {loadingOutline ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {loadingOutline ? 'Đang lập dàn ý...' : 'Lập dàn ý slide'}
            </button>
          </div>
        </form>
      )}

      {/* OUTLINE REVIEW MODE */}
      {mode === 'outline' && (
        <div className="max-w-4xl mx-auto p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-5 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1">
              <label className="text-xs text-slate-500">Tiêu đề bài thuyết trình</label>
              <input
                value={outlineTitle}
                onChange={(e) => setOutlineTitle(e.target.value)}
                className="w-full font-display text-lg font-semibold bg-transparent border-b border-slate-200 dark:border-white/10 pb-1 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <button
              onClick={handleGenerateDeck}
              disabled={loadingDeck}
              className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white hover:opacity-90 flex items-center gap-2 disabled:opacity-60 shrink-0"
            >
              {loadingDeck ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {loadingDeck ? 'Đang sinh bộ slide...' : 'Tạo bộ slide hoàn chỉnh'}
            </button>
          </div>

          <div className="space-y-3">
            {outline.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/[0.08] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <span className="font-mono text-xs text-[#2563EB] dark:text-[#7DA0FF] font-semibold">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      value={item.title}
                      onChange={(e) =>
                        setOutline((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                        )
                      }
                      className="flex-1 bg-transparent font-medium text-sm focus:outline-none"
                    />
                  </div>
                  <select
                    value={item.suggestedLayout}
                    onChange={(e) =>
                      setOutline((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, suggestedLayout: e.target.value as SlideLayout } : x
                        )
                      )
                    }
                    className="h-7 px-2 rounded bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-xs"
                  >
                    {LAYOUT_OPTIONS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => setOutline((prev) => prev.filter((_x, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-500"
                    title="Xóa slide khỏi dàn ý"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mục tiêu: {item.purpose} · Gợi ý hình ảnh: {item.visualIdea}
                </p>
                <textarea
                  rows={2}
                  value={item.keyPoints.join('\n')}
                  onChange={(e) =>
                    setOutline((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? { ...x, keyPoints: e.target.value.split('\n').filter(Boolean) }
                          : x
                      )
                    )
                  }
                  className="w-full p-2.5 rounded bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-xs"
                />
              </div>
            ))}
          </div>

          <button
            onClick={() =>
              setOutline((prev) => [
                ...prev,
                {
                  title: 'Slide bổ sung',
                  purpose: 'Trình bày thêm luận điểm quan trọng',
                  suggestedLayout: 'bullets',
                  keyPoints: ['Luận điểm chính'],
                  visualIdea: 'Bố cục tối giản',
                },
              ])
            }
            className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB] dark:text-[#7DA0FF]"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm slide vào dàn ý
          </button>
        </div>
      )}

      {/* EDIT MODE */}
      {mode === 'edit' && activeDeck && activeSlide && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start no-print">
          {/* Thumbnail rail: horizontal swipe strip on mobile/tablet, vertical column on desktop */}
          <aside className="xl:col-span-2 flex xl:flex-col gap-2.5 overflow-x-auto xl:overflow-x-visible xl:overflow-y-auto xl:max-h-[75vh] pb-2 xl:pb-0 xl:pr-1 -mx-1 px-1">
            {activeDeck.slides.map((s, idx) => (
              <div
                key={s.id}
                onClick={() => setActiveSlideIdx(idx)}
                className={`group cursor-pointer rounded-lg p-1.5 border transition-colors bg-white dark:bg-[#131720] shrink-0 w-36 sm:w-44 xl:w-full ${
                  idx === activeSlideIdx
                    ? 'border-[#2563EB] dark:border-[#4F7CFF]'
                    : 'border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="rounded overflow-hidden">
                  <SlideCanvas
                    slide={s}
                    theme={theme}
                    accentColor={activeDeck.accentColor}
                    deckTitle={activeDeck.title}
                    index={idx}
                    total={activeDeck.slides.length}
                    compact
                  />
                </div>
                <div className="flex items-center justify-between mt-1.5 px-0.5 text-[11px] text-slate-500">
                  <span className="font-mono tabular-nums">{idx + 1}</span>
                  <div className="flex items-center gap-0.5 opacity-100 xl:opacity-0 xl:group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSlide(idx, -1);
                      }}
                      title="Lên"
                      className="p-1 xl:p-0.5 hover:text-[#2563EB]"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSlide(idx, 1);
                      }}
                      title="Xuống"
                      className="p-1 xl:p-0.5 hover:text-[#2563EB]"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateSlide(idx);
                      }}
                      title="Nhân bản"
                      className="p-1 xl:p-0.5 hover:text-[#2563EB]"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSlide(idx);
                      }}
                      title="Xóa"
                      className="p-1 xl:p-0.5 hover:text-rose-500"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <button
              onClick={addSlide}
              className="shrink-0 w-28 xl:w-full py-2.5 rounded-lg border border-dashed border-slate-300 dark:border-white/20 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-[#2563EB] flex items-center justify-center gap-1.5 min-h-[44px]"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm slide
            </button>
          </aside>

          {/* Center canvas + speaker notes */}
          <div className="xl:col-span-6 space-y-4">
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-sm">
              <SlideCanvas
                slide={activeSlide}
                theme={theme}
                accentColor={activeDeck.accentColor}
                fontSizeScale={activeDeck.fontSizeScale}
                deckTitle={activeDeck.title}
                index={activeSlideIdx}
                total={activeDeck.slides.length}
              />
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Ghi chú thuyết trình (Speaker Notes)</span>
                <span className="font-mono tabular-nums">
                  Slide {activeSlideIdx + 1} / {activeDeck.slides.length}
                </span>
              </div>
              <textarea
                rows={3}
                value={activeSlide.speakerNotes}
                onChange={(e) => updateSlide(activeSlideIdx, { speakerNotes: e.target.value })}
                placeholder="Nội dung nói chi tiết khi trình chiếu slide này..."
                className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <CitationsBlock citations={activeDeck.citations} compact />
          </div>

          {/* Right inspector */}
          <aside className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-4 max-h-[78vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] pb-3">
              <h3 className="font-display text-sm font-semibold">Chỉnh sửa slide & giao diện</h3>
              <button
                onClick={async () => {
                  await removePresentation(activeDeck.id);
                  setActiveDeckId(null);
                  setMode('create');
                  notify('info', 'Đã xóa bài thuyết trình.');
                }}
                className="text-xs text-rose-500 hover:underline"
              >
                Xóa bộ slide
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500">Bố cục slide</label>
              <select
                value={activeSlide.layout}
                onChange={(e) => updateSlide(activeSlideIdx, { layout: e.target.value as SlideLayout })}
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
              >
                {LAYOUT_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500">Tiêu đề slide</label>
              <input
                value={activeSlide.title}
                onChange={(e) => updateSlide(activeSlideIdx, { title: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500">Phụ đề (tùy chọn)</label>
              <input
                value={activeSlide.subtitle ?? ''}
                onChange={(e) => updateSlide(activeSlideIdx, { subtitle: e.target.value })}
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500">Nội dung chính (mỗi dòng 1 ý)</label>
              <textarea
                rows={4}
                value={activeSlide.bullets.join('\n')}
                onChange={(e) =>
                  updateSlide(activeSlideIdx, { bullets: e.target.value.split('\n') })
                }
                className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs leading-relaxed"
              />
            </div>

            {activeSlide.layout === 'two-column' && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-500">Tiêu đề cột phải</label>
                  <input
                    value={activeSlide.rightColumnTitle ?? ''}
                    onChange={(e) => updateSlide(activeSlideIdx, { rightColumnTitle: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-500">Nội dung cột phải</label>
                  <textarea
                    rows={3}
                    value={(activeSlide.rightColumnBullets ?? []).join('\n')}
                    onChange={(e) =>
                      updateSlide(activeSlideIdx, { rightColumnBullets: e.target.value.split('\n') })
                    }
                    className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
                  />
                </div>
              </>
            )}

            {/* Visuals controls (SVG/Chart + manual image upload) */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-500">Khối trực quan trên slide</label>
                <select
                  value={activeSlide.visualType}
                  onChange={(e) =>
                    updateSlide(activeSlideIdx, { visualType: e.target.value as SlideVisualType })
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="none">Không dùng khối phụ</option>
                  <option value="svg-flow">Sơ đồ luồng SVG</option>
                  <option value="svg-grid">Lưới thẻ SVG</option>
                  <option value="chart">Biểu đồ cột từ số liệu</option>
                  <option value="image">Hình ảnh minh họa</option>
                </select>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={processingSlideImage}
                    onClick={() => imgInputRef.current?.click()}
                    className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    {processingSlideImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    Tải ảnh lên
                  </button>
                  <button
                    type="button"
                    disabled={processingSlideImage}
                    onClick={handlePasteSlideImageClick}
                    className="min-h-[44px] sm:min-h-[36px] px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    Dán ảnh (Ctrl+V)
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Hỗ trợ PNG, JPG, WEBP, GIF, BMP hoặc dán trực tiếp từ clipboard; tự động nén nét để xuất PPTX.
                </p>
                {activeSlide.imageUrl && (
                  <button
                    type="button"
                    onClick={() => updateSlide(activeSlideIdx, { imageUrl: undefined, visualType: 'none' })}
                    className="w-full h-8 px-3 rounded-lg text-xs text-rose-500 hover:bg-rose-500/10"
                  >
                    Gỡ ảnh khỏi slide
                  </button>
                )}
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadSlideImage}
                />
              </div>
            </div>

            {/* Theme & styling */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500">Theme bài thuyết trình</label>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {SLIDE_THEMES.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => updateDeck({ themeId: t.id, accentColor: t.accent })}
                      className={`p-2 rounded-lg border text-left text-xs transition-colors ${
                        activeDeck.themeId === t.id
                          ? 'border-[#2563EB] dark:border-[#4F7CFF]'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                      style={{ backgroundColor: t.bg, color: t.text }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: t.accent }} />
                        <span className="truncate font-medium">{t.name}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="text-xs font-medium text-slate-500">Màu nhấn</label>
                <input
                  type="color"
                  value={activeDeck.accentColor || theme.accent}
                  onChange={(e) => updateDeck({ accentColor: e.target.value })}
                  className="w-9 h-7 rounded cursor-pointer bg-transparent border-0"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Cỡ chữ toàn bộ slide</span>
                  <span className="font-mono tabular-nums">{Math.round(activeDeck.fontSizeScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={1.2}
                  step={0.05}
                  value={activeDeck.fontSizeScale}
                  onChange={(e) => updateDeck({ fontSizeScale: Number(e.target.value) })}
                  className="w-full accent-[#2563EB]"
                />
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Fullscreen 16:9 presentation preview */}
      {fullscreen && activeDeck && activeSlide && (
        <div className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center p-4 no-print">
          <div className="w-full max-w-6xl rounded-xl overflow-hidden shadow-2xl">
            <SlideCanvas
              slide={activeSlide}
              theme={theme}
              accentColor={activeDeck.accentColor}
              fontSizeScale={activeDeck.fontSizeScale}
              deckTitle={activeDeck.title}
              index={activeSlideIdx}
              total={activeDeck.slides.length}
            />
          </div>
          <div className="mt-4 flex items-center gap-3 text-white text-xs">
            <button
              onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono tabular-nums">
              {activeSlideIdx + 1} / {activeDeck.slides.length}
            </span>
            <button
              onClick={() => setActiveSlideIdx((i) => Math.min(activeDeck.slides.length - 1, i + 1))}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowNotesInFs((v) => !v)}
              className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20"
            >
              {showNotesInFs ? 'Ẩn ghi chú' : 'Hiện ghi chú'}
            </button>
            <button
              onClick={() => setFullscreen(false)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
              aria-label="Thoát trình chiếu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {showNotesInFs && (
            <div className="mt-3 max-w-4xl w-full px-4 py-2.5 rounded-lg bg-slate-900 text-slate-200 text-xs">
              {activeSlide.speakerNotes || 'Chưa có ghi chú thuyết trình.'}
            </div>
          )}
        </div>
      )}

      {/* Landscape Print-to-PDF container (hidden on screen, shown during print) */}
      {activeDeck && (
        <div className="print-only">
          {activeDeck.slides.map((s, idx) => (
            <div key={s.id} className="print-slide-page">
              <SlideCanvas
                slide={s}
                theme={theme}
                accentColor={activeDeck.accentColor}
                fontSizeScale={activeDeck.fontSizeScale}
                deckTitle={activeDeck.title}
                index={idx}
                total={activeDeck.slides.length}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
