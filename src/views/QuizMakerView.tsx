import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  RotateCw,
  Send,
  Shuffle,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useEcosystem } from '../context/EcosystemContext';
import { Citation, QuizDifficulty, QuizSet } from '../types/forge';
import { aiGenerateQuiz } from '../lib/aiClient';
import { uid } from '../lib/storage';
import { exportQuizDocx, exportQuizMarkdown } from '../lib/exporters';
import {
  buildQuizPayload,
  collectCitations,
  formatCitationsForPrompt,
} from '../lib/ecosystem';
import { CitationsBlock } from '../components/CitationsBlock';
import { compactContextText } from '../lib/fileParser';

const DIFF_LABELS: Record<QuizDifficulty, string> = {
  easy: 'Cơ bản (Dễ)',
  medium: 'Trung bình',
  hard: 'Nâng cao (Khó)',
};

export const QuizMakerView: React.FC = () => {
  const {
    quizzes,
    documents,
    prefs,
    saveQuiz,
    removeQuiz,
    logHistory,
    notify,
    handoff,
    consumeHandoff,
  } = useWorkspace();
  const { openSendModal } = useEcosystem();

  const [mode, setMode] = useState<'create' | 'practice' | 'flashcards' | 'key'>(
    quizzes.length > 0 ? 'practice' : 'create'
  );
  const [activeId, setActiveId] = useState<string | null>(quizzes[0]?.id ?? null);

  // Form
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('medium');
  const [mcCount, setMcCount] = useState(5);
  const [essayCount, setEssayCount] = useState(2);
  const [fcCount, setFcCount] = useState(6);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [pendingCitations, setPendingCitations] = useState<Citation[]>([]);
  const [pendingPacketId, setPendingPacketId] = useState<string | undefined>(undefined);
  const [generating, setGenerating] = useState(false);

  // Practice state
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState(false);

  // Flashcards state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const activeQuiz = quizzes.find((q) => q.id === activeId) ?? quizzes[0] ?? null;

  useEffect(() => {
    if (handoff && handoff.target === 'quizzes') {
      if (handoff.initialTitle) setTopic(handoff.initialTitle);
      if (handoff.documentIds?.length) setSelectedDocIds(handoff.documentIds);
      setPendingCitations(handoff.citations ?? []);
      setPendingPacketId(handoff.sourcePacketId);
      setMode('create');
      consumeHandoff();
    }
  }, [handoff, consumeHandoff]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    if (mcCount === 0 && essayCount === 0 && fcCount === 0) {
      notify('warning', 'Hãy chọn ít nhất 1 câu trắc nghiệm, tự luận hoặc thẻ flashcard.');
      return;
    }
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

      const res = await aiGenerateQuiz({
        topic: topic.trim(),
        sourceText,
        difficulty,
        multipleChoiceCount: mcCount,
        essayCount,
        flashcardCount: fcCount,
        language: prefs.defaultLanguage,
      });

      const now = Date.now();
      const quiz: QuizSet = {
        id: uid('quiz'),
        projectId: null,
        title: res.title,
        topic: topic.trim(),
        difficulty,
        sourceDocumentIds: selectedDocIds,
        citations: mergedCitations,
        sourcePacketId: pendingPacketId,
        questions: res.questions.map((q) => ({ ...q, id: uid('q') })),
        flashcards: res.flashcards.map((c) => ({ ...c, id: uid('fc') })),
        createdAt: now,
        updatedAt: now,
      };
      await saveQuiz(quiz);
      setPendingCitations([]);
      setPendingPacketId(undefined);
      setActiveId(quiz.id);
      setAnswers({});
      setGraded(false);
      setCardIdx(0);
      setFlipped(false);
      setMode('practice');
      await logHistory({
        module: 'quizzes',
        title: quiz.title,
        targetId: quiz.id,
        action: 'Tạo đề kiểm tra',
        summary: `${quiz.questions.length} câu hỏi · ${quiz.flashcards.length} flashcards.`,
      });
      notify('success', `Đã tạo bộ câu hỏi "${quiz.title}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Lỗi khi tạo bộ câu hỏi.');
    } finally {
      setGenerating(false);
    }
  };

  const mcQuestions = activeQuiz?.questions.filter((q) => q.type === 'multiple_choice') ?? [];
  const mcCorrect = mcQuestions.filter((q) => answers[q.id] === q.correctAnswer).length;

  const handleGrade = async () => {
    if (!activeQuiz) return;
    setGraded(true);
    if (mcQuestions.length > 0) {
      await saveQuiz({
        ...activeQuiz,
        bestScore: { correct: mcCorrect, total: mcQuestions.length, takenAt: Date.now() },
        updatedAt: Date.now(),
      });
      notify('success', `Kết quả trắc nghiệm: ${mcCorrect} / ${mcQuestions.length} câu đúng.`);
    } else {
      notify('info', 'Đã mở đáp án và giải thích chi tiết.');
    }
  };

  const currentCard = activeQuiz?.flashcards[cardIdx];

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06]">
            {[
              { id: 'create' as const, label: 'Tạo mới' },
              { id: 'practice' as const, label: 'Luyện tập', disabled: !activeQuiz },
              { id: 'flashcards' as const, label: 'Flashcards', disabled: !activeQuiz?.flashcards.length },
              { id: 'key' as const, label: 'Đáp án & giải thích', disabled: !activeQuiz },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setMode(t.id)}
                disabled={t.disabled}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap disabled:opacity-40 ${
                  mode === t.id
                    ? 'bg-white dark:bg-[#1E2433] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {quizzes.length > 0 && mode !== 'create' && (
            <select
              value={activeQuiz?.id ?? ''}
              onChange={(e) => {
                setActiveId(e.target.value);
                setAnswers({});
                setGraded(false);
                setCardIdx(0);
                setFlipped(false);
              }}
              className="h-9 px-3 rounded-lg bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-xs max-w-[240px]"
            >
              {quizzes.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {activeQuiz && mode !== 'create' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => exportQuizMarkdown(activeQuiz)}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              MD
            </button>
            <button
              onClick={() => openSendModal(buildQuizPayload(activeQuiz))}
              className="h-9 px-3 rounded-lg text-xs font-medium border border-[#2563EB]/40 dark:border-[#4F7CFF]/40 text-[#2563EB] dark:text-[#7DA0FF] bg-[#2563EB]/5 dark:bg-[#4F7CFF]/10 hover:bg-[#2563EB]/10 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Gửi về NEXUS AI
            </button>
            <button
              onClick={async () => {
                try {
                  await exportQuizDocx(activeQuiz);
                  notify('success', 'Đã xuất đề kiểm tra DOCX.');
                } catch (err) {
                  notify('error', err instanceof Error ? err.message : 'Lỗi xuất tệp DOCX.');
                }
              }}
              className="h-9 px-3 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất DOCX
            </button>
            <button
              onClick={async () => {
                await removeQuiz(activeQuiz.id);
                setActiveId(null);
                setMode('create');
              }}
              className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"
              title="Xóa bộ câu hỏi"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Create form */}
      {mode === 'create' && (
        <form
          onSubmit={handleGenerate}
          className="max-w-3xl mx-auto p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-5"
        >
          <div>
            <h2 className="font-display text-lg font-semibold">Tạo đề kiểm tra & Flashcards</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Sinh câu hỏi trắc nghiệm, tự luận và thẻ ghi nhớ kèm đáp án, giải thích chi tiết từ tài liệu nguồn.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Chủ đề ôn tập</label>
            <input
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ví dụ: Kiến thức nền tảng về Trí tuệ nhân tạo & Kiểm chứng nguồn"
              className="w-full h-11 px-3.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Độ khó</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
                className="w-full h-10 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-xs"
              >
                <option value="easy">Dễ</option>
                <option value="medium">Trung bình</option>
                <option value="hard">Khó</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Trắc nghiệm</label>
              <input
                type="number"
                min={0}
                max={20}
                value={mcCount}
                onChange={(e) => setMcCount(Math.max(0, Math.min(20, Number(e.target.value))))}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Tự luận</label>
              <input
                type="number"
                min={0}
                max={10}
                value={essayCount}
                onChange={(e) => setEssayCount(Math.max(0, Math.min(10, Number(e.target.value))))}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Flashcards</label>
              <input
                type="number"
                min={0}
                max={20}
                value={fcCount}
                onChange={(e) => setFcCount(Math.max(0, Math.min(20, Number(e.target.value))))}
                className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
              />
            </div>
          </div>

          {documents.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Tài liệu nguồn đính kèm
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                {documents.map((d) => {
                  const checked = selectedDocIds.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${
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
              title="Trích dẫn gốc sẽ được bảo toàn trong bộ câu hỏi"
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
              {generating ? 'Đang tạo bộ câu hỏi...' : 'Tạo đề & Flashcards'}
            </button>
          </div>
        </form>
      )}

      {/* Practice Mode */}
      {mode === 'practice' && activeQuiz && (
        <div className="space-y-4">
          <div className="p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">{activeQuiz.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {DIFF_LABELS[activeQuiz.difficulty]} · {activeQuiz.questions.length} câu hỏi
                {activeQuiz.bestScore
                  ? ` · Điểm cao nhất: ${activeQuiz.bestScore.correct}/${activeQuiz.bestScore.total}`
                  : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {graded && (
                <span className="text-sm font-semibold text-[#2563EB] dark:text-[#7DA0FF] tabular-nums">
                  {mcCorrect} / {mcQuestions.length} đúng
                </span>
              )}
              <button
                onClick={() => {
                  setAnswers({});
                  setGraded(false);
                }}
                className="px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10"
              >
                Làm lại
              </button>
              <button
                onClick={handleGrade}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white"
              >
                Chấm điểm
              </button>
            </div>
          </div>

          {activeQuiz.questions.map((q, idx) => {
            const userAns = answers[q.id] ?? '';
            const isCorrect = q.type === 'multiple_choice' && userAns === q.correctAnswer;
            return (
              <div
                key={q.id}
                className="p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="font-medium text-sm sm:text-[15px]">
                    <span className="font-mono text-xs text-[#2563EB] dark:text-[#7DA0FF] mr-2">
                      Câu {idx + 1}.
                    </span>
                    {q.prompt}
                  </div>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {q.type === 'multiple_choice' ? 'Trắc nghiệm' : 'Tự luận'}
                  </span>
                </div>

                {q.type === 'multiple_choice' && q.options ? (
                  <div className="space-y-2">
                    {q.options.map((opt, oi) => {
                      const selected = userAns === opt;
                      const isRightOpt = opt === q.correctAnswer;
                      let cls =
                        'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.04]';
                      if (graded && isRightOpt) {
                        cls = 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
                      } else if (graded && selected && !isRightOpt) {
                        cls = 'border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300';
                      } else if (selected) {
                        cls = 'border-[#2563EB] dark:border-[#4F7CFF] bg-[#2563EB]/10';
                      }
                      return (
                        <button
                          key={oi}
                          type="button"
                          disabled={graded}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-colors flex items-center justify-between gap-2 ${cls}`}
                        >
                          <span>
                            <strong className="font-mono text-xs mr-2">
                              {String.fromCharCode(65 + oi)}.
                            </strong>
                            {opt}
                          </span>
                          {graded && isRightOpt && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                          {graded && selected && !isRightOpt && <XCircle className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    value={userAns}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Nhập câu trả lời của bạn..."
                    className="w-full p-3 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200 dark:border-white/10 text-sm"
                  />
                )}

                {graded && (
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0C0F14] border border-slate-200/70 dark:border-white/[0.06] text-xs space-y-1">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {q.type === 'multiple_choice'
                        ? isCorrect
                          ? 'Chính xác'
                          : `Chưa đúng · Đáp án đúng: ${q.correctAnswer}`
                        : `Đáp án gợi ý: ${q.correctAnswer}`}
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{q.explanation}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Flashcards Mode */}
      {mode === 'flashcards' && activeQuiz && currentCard && (
        <div className="max-w-2xl mx-auto space-y-5 py-4">
          <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>
              Thẻ {cardIdx + 1} / {activeQuiz.flashcards.length}
            </span>
            <button
              onClick={() => {
                const shuffled = [...activeQuiz.flashcards].sort(() => Math.random() - 0.5);
                saveQuiz({ ...activeQuiz, flashcards: shuffled, updatedAt: Date.now() });
                setCardIdx(0);
                setFlipped(false);
              }}
              className="flex items-center gap-1.5 hover:text-[#2563EB]"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Trộn thẻ
            </button>
          </div>

          <div
            onClick={() => setFlipped((f) => !f)}
            className="perspective-1000 cursor-pointer h-72 sm:h-80"
          >
            <div
              className={`relative w-full h-full transition-transform duration-500 transform-style-3d ${
                flipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front */}
              <div className="absolute inset-0 backface-hidden rounded-2xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-8 flex flex-col items-center justify-center text-center">
                <div className="text-xs text-slate-400 mb-3">Mặt trước · Chạm để lật</div>
                <p className="font-display text-lg sm:text-xl font-semibold leading-relaxed">
                  {currentCard.front}
                </p>
                {showHint && currentCard.hint && (
                  <p className="mt-4 text-xs text-[#2563EB] dark:text-[#7DA0FF]">
                    Gợi ý: {currentCard.hint}
                  </p>
                )}
              </div>
              {/* Back */}
              <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl bg-[#2563EB]/10 dark:bg-[#4F7CFF]/15 border border-[#2563EB]/30 p-8 flex flex-col items-center justify-center text-center">
                <div className="text-xs text-[#2563EB] dark:text-[#7DA0FF] mb-3">Đáp án</div>
                <p className="text-base sm:text-lg leading-relaxed text-[#0F172A] dark:text-[#F1F5F9]">
                  {currentCard.back}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => {
                setCardIdx((i) => (i - 1 + activeQuiz.flashcards.length) % activeQuiz.flashcards.length);
                setFlipped(false);
                setShowHint(false);
              }}
              className="p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setFlipped((f) => !f)}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-[#2563EB] dark:bg-[#4F7CFF] text-white flex items-center gap-1.5"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Lật thẻ
            </button>
            {currentCard.hint && (
              <button
                onClick={() => setShowHint((h) => !h)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10"
              >
                {showHint ? 'Ẩn gợi ý' : 'Gợi ý'}
              </button>
            )}
            <button
              onClick={() => {
                setCardIdx((i) => (i + 1) % activeQuiz.flashcards.length);
                setFlipped(false);
                setShowHint(false);
              }}
              className="p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Answer Key Mode */}
      {mode === 'key' && activeQuiz && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/[0.08] space-y-5">
          <h2 className="font-display text-lg font-semibold">Đáp án & giải thích chi tiết</h2>
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {activeQuiz.questions.map((q, idx) => (
              <div key={q.id} className="py-4 space-y-1.5">
                <div className="text-sm font-medium">
                  Câu {idx + 1}. {q.prompt}
                </div>
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Đáp án: {q.correctAnswer}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {q.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeQuiz && mode !== 'create' && activeQuiz.citations && activeQuiz.citations.length > 0 && (
        <CitationsBlock citations={activeQuiz.citations} />
      )}
    </div>
  );
};
