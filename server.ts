import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEXT_MODEL = 'gemini-helium';
const FALLBACK_TEXT_MODEL = 'gemini-3.5-flash-lite';
let heliumCooldownUntil = 0;

function getAiClient(req?: Request): GoogleGenAI {
  const headerKey = req?.header('x-gemini-api-key')?.trim();
  const envKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey = headerKey || (envKey && envKey !== 'MY_GEMINI_API_KEY' ? envKey : '');
  if (!apiKey) {
    throw Object.assign(
      new Error('Chưa cấu hình khóa API. Vui lòng nhập Gemini API Key (BYOK) trong Settings hoặc cấu hình trên máy chủ.'),
      { statusCode: 401 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 25000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function isTransientOrQuotaError(err: unknown): boolean {
  const rawMsg = err instanceof Error ? err.message : String(err);
  const statusHint =
    (err as { status?: number; statusCode?: number })?.statusCode ?? (err as { status?: number })?.status;
  return (
    statusHint === 429 ||
    statusHint === 503 ||
    rawMsg.includes('429') ||
    rawMsg.includes('503') ||
    rawMsg.includes('RESOURCE_EXHAUSTED') ||
    rawMsg.includes('UNAVAILABLE') ||
    rawMsg.includes('high demand') ||
    rawMsg.includes('TimeoutError') ||
    rawMsg.includes('AbortError') ||
    rawMsg.includes('aborted')
  );
}

async function runInteraction(
  ai: GoogleGenAI,
  params: Record<string, unknown> & { input: unknown },
  timeoutMs = 24000
) {
  const useHeliumFirst = Date.now() >= heliumCooldownUntil;
  const primaryModel = useHeliumFirst ? TEXT_MODEL : FALLBACK_TEXT_MODEL;

  try {
    return await ai.interactions.create(
      { ...params, model: primaryModel, stream: false } as Parameters<GoogleGenAI['interactions']['create']>[0] & { stream: false },
      { maxRetries: primaryModel === TEXT_MODEL ? 0 : 2, signal: AbortSignal.timeout(timeoutMs) }
    );
  } catch (err) {
    if (primaryModel === TEXT_MODEL && isTransientOrQuotaError(err)) {
      heliumCooldownUntil = Date.now() + 5 * 60 * 1000;
      return await ai.interactions.create(
        { ...params, model: FALLBACK_TEXT_MODEL, stream: false } as Parameters<GoogleGenAI['interactions']['create']>[0] & { stream: false },
        { maxRetries: 2, signal: AbortSignal.timeout(timeoutMs) }
      );
    }
    throw err;
  }
}

async function streamInteraction(
  ai: GoogleGenAI,
  params: Record<string, unknown> & { input: unknown },
  timeoutMs = 45000
) {
  const useHeliumFirst = Date.now() >= heliumCooldownUntil;
  const primaryModel = useHeliumFirst ? TEXT_MODEL : FALLBACK_TEXT_MODEL;

  try {
    return await ai.interactions.create(
      { ...params, model: primaryModel, stream: true } as Parameters<GoogleGenAI['interactions']['create']>[0] & { stream: true },
      { maxRetries: primaryModel === TEXT_MODEL ? 0 : 2, signal: AbortSignal.timeout(timeoutMs) }
    );
  } catch (err) {
    if (primaryModel === TEXT_MODEL && isTransientOrQuotaError(err)) {
      heliumCooldownUntil = Date.now() + 5 * 60 * 1000;
      return await ai.interactions.create(
        { ...params, model: FALLBACK_TEXT_MODEL, stream: true } as Parameters<GoogleGenAI['interactions']['create']>[0] & { stream: true },
        { maxRetries: 2, signal: AbortSignal.timeout(timeoutMs) }
      );
    }
    throw err;
  }
}

function normalizeAiError(err: unknown): { status: number; message: string; code?: string } {
  const rawMsg = err instanceof Error ? err.message : String(err);
  const statusHint = (err as { status?: number; statusCode?: number })?.statusCode ??
    (err as { status?: number })?.status;

  if (rawMsg.includes('TimeoutError') || rawMsg.includes('aborted due to timeout')) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'Máy chủ AI phản hồi quá lâu (timeout). Vui lòng thử lại sau vài giây.',
    };
  }
  if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand')) {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Hệ thống AI đang quá tải tạm thời (503). Vui lòng thử lại sau ít giây.',
    };
  }
  if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429') || statusHint === 429) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message:
        'Đã vượt giới hạn hạn mức Gemini API (429). Vui lòng thử lại sau ít phút hoặc nâng cấp khóa API trả phí trong Settings > Secrets.',
    };
  }
  if (
    rawMsg.includes('API_KEY_INVALID') ||
    rawMsg.includes('PERMISSION_DENIED') ||
    statusHint === 403
  ) {
    return {
      status: 403,
      code: 'API_KEY_ERROR',
      message:
        'Khóa Gemini API không hợp lệ hoặc chưa đủ quyền cho tác vụ này. Vui lòng kiểm tra Settings > Secrets.',
    };
  }
  if (statusHint === 400 || rawMsg.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      code: 'INVALID_ARGUMENT',
      message: `Yêu cầu không hợp lệ: ${rawMsg.slice(0, 220)}`,
    };
  }
  return {
    status: typeof statusHint === 'number' && statusHint >= 400 && statusHint < 600 ? statusHint : 500,
    code: 'INTERNAL_ERROR',
    message: rawMsg || 'Đã xảy ra lỗi khi gọi dịch vụ AI.',
  };
}

function safeJsonParse<T>(raw: string | undefined, fallbackMsg: string): T {
  const text = (raw ?? '').trim();
  if (!text) {
    throw Object.assign(new Error(fallbackMsg), { statusCode: 502 });
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    const stripped = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
      return JSON.parse(stripped) as T;
    } catch {
      const start = stripped.indexOf('{');
      const end = stripped.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try {
          return JSON.parse(stripped.slice(start, end + 1)) as T;
        } catch {
          // fall through
        }
      }
      throw Object.assign(new Error(fallbackMsg), { statusCode: 502 });
    }
  }
}

function truncateContext(text: string, maxChars = 60000): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n\n[...Đã cắt bớt để đảm bảo giới hạn ngữ cảnh...]`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (req: Request, res: Response) => {
    const serverKey = process.env.GEMINI_API_KEY?.trim();
    const hasServerApiKey = Boolean(serverKey && serverKey !== 'MY_GEMINI_API_KEY');
    const hasCustomKey = Boolean(req.header('x-gemini-api-key')?.trim());
    res.json({
      ok: true,
      hasApiKey: hasServerApiKey || hasCustomKey,
      hasServerApiKey,
    });
  });

  app.post('/api/ai/test-key', async (req: Request, res: Response) => {
    const apiKey = req.header('x-gemini-api-key')?.trim() || (typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '');
    if (!apiKey) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập API Key để kiểm tra.' });
    }
    const started = Date.now();
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 15000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
      await ai.interactions.create({
        model: FALLBACK_TEXT_MODEL,
        input: 'Reply with OK',
      });
      return res.json({
        ok: true,
        model: FALLBACK_TEXT_MODEL,
        latencyMs: Date.now() - started,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAuth =
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.toLowerCase().includes('api key');
      return res.status(isAuth ? 401 : 502).json({
        ok: false,
        error: isAuth
          ? 'API Key không hợp lệ hoặc không có quyền truy cập Gemini API.'
          : `Không thể kết nối tới Gemini (${msg.slice(0, 120)}).`,
      });
    }
  });

  // 1. Extract text & summary from PDF or Image using multimodal input
  const extractDocSchema = z.object({
    filename: z.string().min(1).max(300),
    mimeType: z.enum(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
    base64Data: z.string().min(4),
    language: z.enum(['vi', 'en']).default('vi'),
  });

  app.post('/api/ai/extract-document', async (req: Request, res: Response) => {
    try {
      const parsed = extractDocSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Định dạng hoặc dữ liệu tệp tải lên không hợp lệ. Vui lòng thử lại với PDF hoặc ảnh PNG/JPG/WEBP.',
        });
      }
      const { filename, mimeType, base64Data, language } = parsed.data;
      const ai = getAiClient(req);

      const blockType = mimeType === 'application/pdf' ? 'document' : 'image';
      const promptText =
        language === 'vi'
          ? `Hãy đọc toàn bộ tài liệu/hình ảnh "${filename}". Trích xuất chính xác văn bản (bảo toàn cấu trúc tiêu đề, danh sách và số liệu bảng). Nếu hình ảnh là biểu đồ, sơ đồ, slide hoặc ảnh chụp có ít chữ, hãy mô tả đầy đủ nội dung trực quan, nhãn, số liệu và thông tin chính nhìn thấy được vào trường extractedText để đảm bảo KHÔNG bao giờ trả về chuỗi rỗng. Viết bản tóm tắt ngắn 2–3 câu bằng tiếng Việt và gợi ý 2–4 tag phân loại. Tuyệt đối KHÔNG bịa thêm dữ liệu không xuất hiện trong nguồn.`
          : `Read the entire document/image "${filename}". Extract accurate text (preserving headings, lists, and table numbers). If the image is a chart, diagram, slide, or photo with sparse text, also include a clear factual description of visible visual elements, labels, and numbers in extractedText so extractedText is NEVER empty. Write a concise 2–3 sentence summary in English and suggest 2–4 category tags. Do NOT invent information absent from the source.`;

      const interaction = await runInteraction(ai, {
        system_instruction:
          'You are a high-accuracy document processing and multimodal OCR engine. Extract verbatim text, table numbers, and factual visual descriptions from the provided file without hallucination. Return strictly valid JSON matching the requested schema.',
        input: [
          {
            type: blockType,
            mime_type: mimeType,
            data: base64Data,
          },
          { type: 'text', text: promptText },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              extractedText: { type: 'string' },
              summary: { type: 'string' },
              tags: { type: 'array', items: { type: 'string' } },
            },
            required: ['extractedText', 'summary', 'tags'],
          },
        },
        store: false,
      });

      const data = safeJsonParse<{ extractedText: string; summary: string; tags: string[] }>(
        interaction.output_text,
        'Không nhận được kết quả trích xuất từ tài liệu.'
      );
      const summary = (data.summary ?? '').trim();
      const extractedText =
        (data.extractedText ?? '').trim() ||
        summary ||
        `Tài liệu hình ảnh "${filename}" đã được nạp (chưa nhận diện được văn bản rõ ràng).`;
      return res.json({
        extractedText,
        summary: summary || extractedText.slice(0, 220),
        tags: Array.isArray(data.tags) && data.tags.length > 0 ? data.tags : ['Hình ảnh'],
      });
    } catch (err) {
      const normalized = normalizeAiError(err);
      return res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  });

  // 2. Document Studio tasks
  const docTaskSchema = z.object({
    task: z.enum([
      'summarize',
      'rewrite',
      'translate',
      'structure',
      'extract_data',
      'qa',
      'compare',
    ]),
    documents: z
      .array(
        z.object({
          name: z.string().min(1).max(300),
          content: z.string().trim().min(1, 'Tài liệu nguồn chưa có nội dung văn bản.'),
        })
      )
      .min(1)
      .max(10),
    instruction: z.string().max(4000).optional().default(''),
    targetLanguage: z.string().max(50).optional().default('Tiếng Việt'),
  });

  app.post('/api/ai/document-task', async (req: Request, res: Response) => {
    try {
      const parsed = docTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Tài liệu nguồn chưa có nội dung văn bản hợp lệ hoặc tham số tác vụ chưa đúng.',
        });
      }
      const { task, documents, instruction, targetLanguage } = parsed.data;
      const ai = getAiClient(req);

      const perDocBudget = Math.max(4000, Math.floor(45000 / documents.length));
      const combinedContext = documents
        .map((d, i) => `=== TÀI LIỆU ${i + 1}: ${d.name} ===\n${truncateContext(d.content, perDocBudget)}`)
        .join('\n\n');

      const multiDocNote =
        documents.length > 1
          ? ` (Tổng hợp xuyên suốt cả ${documents.length} tài liệu nguồn và nêu rõ nguồn theo từng ý.)`
          : '';

      const taskDirective: Record<string, string> = {
        summarize:
          `Tạo bản tóm tắt & tổng hợp thông tin có cấu trúc gồm: (1) Tổng quan ngắn gọn, (2) Các luận điểm & số liệu chính, (3) Kết luận / điểm cần lưu ý.${multiDocNote} ${instruction}`,
        rewrite:
          `Viết lại nội dung tài liệu mạch lạc, chuyên nghiệp, dễ đọc hơn nhưng giữ nguyên 100% ý nghĩa và số liệu gốc.${multiDocNote} ${instruction}`,
        translate:
          `Dịch chính xác toàn bộ nội dung sang ${targetLanguage}, giữ nguyên cấu trúc tiêu đề, thuật ngữ chuyên ngành và số liệu.`,
        structure:
          `Phân tích cấu trúc tài liệu: mục tiêu, bố cục từng phần, luận điểm trung tâm, bằng chứng/số liệu và các khoảng trống thông tin nếu có.${multiDocNote} ${instruction}`,
        extract_data:
          `Trích xuất toàn bộ số liệu, mốc thời gian, thực thể hoặc bảng thông tin quan trọng trong tài liệu thành bảng cấu trúc (field table). Nếu không có bảng số liệu rõ ràng, liệt kê các cặp thuộc tính–giá trị xác thực từ nguồn.${multiDocNote} ${instruction}`,
        qa:
          `Trả lời câu hỏi sau CHỈ DỰA TRÊN tài liệu nguồn đã cung cấp. Nếu tài liệu không đề cập, hãy nói rõ "Tài liệu nguồn không chứa thông tin này." Câu hỏi: ${instruction}`,
        compare:
          `So sánh chi tiết các tài liệu nguồn theo: điểm tương đồng, điểm khác biệt, mâu thuẫn số liệu (nếu có) và bảng đối chiếu tổng hợp. ${instruction}`,
      };

      const interaction = await runInteraction(ai, {
        system_instruction:
          'You are FORGE AI Document Analyst. Ground every claim strictly in the provided source documents. Never fabricate statistics, dates, or quotes. Cite source document names in the citations array. Write responses in Vietnamese unless translating to another language.',
        input: `${taskDirective[task]}\n\n${combinedContext}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              content: { type: 'string', description: 'Clean Markdown prose (no raw HTML).' },
              hasTable: { type: 'boolean' },
              table: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  headers: { type: 'array', items: { type: 'string' } },
                  rows: {
                    type: 'array',
                    items: { type: 'array', items: { type: 'string' } },
                  },
                },
                required: ['title', 'headers', 'rows'],
              },
              citations: { type: 'array', items: { type: 'string' } },
            },
            required: ['title', 'content', 'hasTable', 'citations'],
          },
        },
        store: false,
      });

      const data = safeJsonParse<{
        title: string;
        content: string;
        hasTable: boolean;
        table?: { title: string; headers: string[]; rows: string[][] };
        citations: string[];
      }>(interaction.output_text, 'Không nhận được kết quả phân tích.');

      return res.json({
        title: data.title,
        content: data.content,
        table: data.hasTable && data.table?.headers?.length ? data.table : undefined,
        citations: data.citations ?? [],
      });
    } catch (err) {
      const normalized = normalizeAiError(err);
      return res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  });

  // 3. Slide Outline Generator
  const slideOutlineSchema = z.object({
    topic: z.string().min(2).max(500),
    sourceText: z.string().max(400000).optional().default(''),
    slideCount: z.number().int().min(3).max(20).default(7),
    audience: z.string().max(200).default('Đại chúng / Chuyên viên'),
    style: z.string().max(200).default('Hiện đại, tối giản'),
    purpose: z.string().max(300).default('Trình bày và thuyết phục'),
    language: z.enum(['vi', 'en']).default('vi'),
  });

  app.post('/api/ai/slide-outline', async (req: Request, res: Response) => {
    try {
      const parsed = slideOutlineSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Thông tin lập dàn ý slide chưa hợp lệ.' });
      }
      const { topic, sourceText, slideCount, audience, style, purpose, language } = parsed.data;
      const ai = getAiClient(req);

      const langLabel = language === 'vi' ? 'Tiếng Việt' : 'English';
      const prompt = `Lập dàn ý bài thuyết trình gồm ĐÚNG ${slideCount} slide bằng ${langLabel}.
Chủ đề: ${topic}
Đối tượng người xem: ${audience}
Phong cách thiết kế: ${style}
Mục đích trình bày: ${purpose}
${sourceText ? `\nTài liệu nguồn tham chiếu (không bịa số liệu ngoài nguồn):\n${truncateContext(sourceText, 25000)}` : ''}

Slide 1 nên dùng layout "title", slide cuối nên dùng layout "closing". Các slide giữa đa dạng hóa layout từ: bullets, two-column, visual-right, metrics, timeline, quote.`;

      const interaction = await runInteraction(ai, {
        system_instruction:
          'You are an executive presentation architect. Design crisp, logical, scannable slide outlines where every slide communicates one clear takeaway.',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              deckTitle: { type: 'string' },
              outline: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    purpose: { type: 'string' },
                    suggestedLayout: {
                      type: 'string',
                      enum: [
                        'title',
                        'bullets',
                        'two-column',
                        'visual-right',
                        'metrics',
                        'quote',
                        'timeline',
                        'closing',
                      ],
                    },
                    keyPoints: { type: 'array', items: { type: 'string' } },
                    visualIdea: { type: 'string' },
                  },
                  required: ['title', 'purpose', 'suggestedLayout', 'keyPoints', 'visualIdea'],
                },
              },
            },
            required: ['deckTitle', 'outline'],
          },
        },
        store: false,
      });

      const data = safeJsonParse<{ deckTitle: string; outline: unknown[] }>(
        interaction.output_text,
        'Không thể tạo dàn ý slide.'
      );
      return res.json(data);
    } catch (err) {
      const normalized = normalizeAiError(err);
      return res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  });

  // 4. Full Editable Slide Deck Generator
  const slideDeckSchema = z.object({
    topic: z.string().min(2).max(500),
    deckTitle: z.string().max(300).optional(),
    sourceText: z.string().max(400000).optional().default(''),
    audience: z.string().max(200).default('Đại chúng'),
    style: z.string().max(200).default('Hiện đại, tối giản'),
    purpose: z.string().max(300).default('Trình bày và thuyết phục'),
    language: z.enum(['vi', 'en']).default('vi'),
    outline: z
      .array(
        z.object({
          title: z.string(),
          purpose: z.string(),
          suggestedLayout: z.string(),
          keyPoints: z.array(z.string()),
          visualIdea: z.string(),
        })
      )
      .min(1)
      .max(20),
  });

  app.post('/api/ai/slide-deck', async (req: Request, res: Response) => {
    try {
      const parsed = slideDeckSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Dữ liệu dàn ý slide không hợp lệ.' });
      }
      const { topic, deckTitle, sourceText, audience, style, purpose, language, outline } = parsed.data;
      const ai = getAiClient(req);
      const langLabel = language === 'vi' ? 'Tiếng Việt' : 'English';

      const prompt = `Tạo bộ slide thuyết trình hoàn chỉnh, sẵn sàng xuất PowerPoint 16:9 bằng ${langLabel} dựa trên dàn ý đã duyệt bên dưới.
Tiêu đề bộ slide: ${deckTitle || topic}
Đối tượng: ${audience} | Phong cách: ${style} | Mục đích: ${purpose}

Quy tắc bắt buộc:
- Giữ đúng số lượng và thứ tự ${outline.length} slide theo dàn ý.
- Mỗi bullet súc tích (dưới 18 từ), không viết đoạn văn dài trên slide.
- Với layout "two-column": điền thêm rightColumnTitle và rightColumnBullets.
- Với layout "metrics": điền mảng metrics (3–4 con số nổi bật). Nếu không có số liệu nguồn, không bịa số % giả; dùng định tính hoặc ghi rõ khung chỉ số cần đo.
- Với visualType: chọn "svg-flow" hoặc "svg-grid" (kèm diagramNodes 3–4 bước/ô ngắn), hoặc "chart" (CHỈ KHI có số liệu thực từ nguồn, kèm chartData), hoặc "image" (kèm imagePrompt tiếng Anh mô tả ảnh minh họa sạch, tối giản, không chữ), hoặc "none".
- Mọi slide đều phải có speakerNotes hữu ích để người thuyết trình nói tự nhiên.

Dàn ý đã duyệt:
${JSON.stringify(outline, null, 2)}
${sourceText ? `\nTài liệu nguồn:\n${truncateContext(sourceText, 25000)}` : ''}`;

      const interaction = await runInteraction(ai, {
        system_instruction:
          'You produce clean, editable, structured 16:9 presentation JSON ready for pptxgenjs export. Keep slide copy tight and executive-ready. Never fabricate quantitative statistics absent from source text.',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              slides: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    layout: {
                      type: 'string',
                      enum: [
                        'title',
                        'bullets',
                        'two-column',
                        'visual-right',
                        'metrics',
                        'quote',
                        'timeline',
                        'closing',
                      ],
                    },
                    title: { type: 'string' },
                    subtitle: { type: 'string' },
                    bullets: { type: 'array', items: { type: 'string' } },
                    rightColumnTitle: { type: 'string' },
                    rightColumnBullets: { type: 'array', items: { type: 'string' } },
                    metrics: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          value: { type: 'string' },
                          label: { type: 'string' },
                        },
                        required: ['value', 'label'],
                      },
                    },
                    speakerNotes: { type: 'string' },
                    visualType: {
                      type: 'string',
                      enum: ['none', 'svg-flow', 'svg-grid', 'chart', 'image'],
                    },
                    diagramNodes: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          title: { type: 'string' },
                          detail: { type: 'string' },
                        },
                        required: ['title', 'detail'],
                      },
                    },
                    chartData: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          label: { type: 'string' },
                          value: { type: 'number' },
                        },
                        required: ['label', 'value'],
                      },
                    },
                    imagePrompt: { type: 'string' },
                  },
                  required: ['layout', 'title', 'bullets', 'speakerNotes', 'visualType'],
                },
              },
            },
            required: ['title', 'slides'],
          },
        },
        store: false,
      });

      const data = safeJsonParse<{ title: string; slides: unknown[] }>(
        interaction.output_text,
        'Không thể tạo nội dung slide chi tiết.'
      );
      return res.json(data);
    } catch (err) {
      const normalized = normalizeAiError(err);
      return res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  });

  // 5. Report Builder
  const reportSchema = z.object({
    topic: z.string().min(2).max(500),
    reportType: z.enum(['academic', 'research', 'project', 'analysis', 'study_guide']).default('research'),
    sourceText: z.string().max(400000).optional().default(''),
    language: z.enum(['vi', 'en']).default('vi'),
    author: z.string().max(150).optional().default('FORGE AI Workspace'),
    sectionCount: z.number().int().min(3).max(8).default(5),
  });

  app.post('/api/ai/report', async (req: Request, res: Response) => {
    try {
      const parsed = reportSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Thông tin tạo báo cáo chưa hợp lệ.' });
      }
      const { topic, reportType, sourceText, language, author, sectionCount } = parsed.data;
      const ai = getAiClient(req);
      const langLabel = language === 'vi' ? 'Tiếng Việt' : 'English';

      const typeMap: Record<string, string> = {
        academic: 'Báo cáo học tập (Academic Report)',
        research: 'Báo cáo nghiên cứu (Research Report)',
        project: 'Báo cáo dự án (Project Report)',
        analysis: 'Báo cáo phân tích (Analytical Report)',
        study_guide:
          'Cẩm nang học tập / Study Guide có cấu trúc rõ ràng (Khái niệm cốt lõi, Ghi chú trọng tâm, Ví dụ minh họa, Câu hỏi tự ôn tập và Mẹo ghi nhớ)',
      };

      const prompt = `Soạn ${typeMap[reportType]} chuyên nghiệp bằng ${langLabel} gồm ${sectionCount} chương/mục rõ ràng.
Chủ đề: ${topic}
Tác giả: ${author}
${sourceText ? `\nTài liệu nguồn (BÁM SÁT số liệu thực, KHÔNG tự bịa số liệu):\n${truncateContext(sourceText, 30000)}` : ''}

Yêu cầu:
- Mỗi mục viết sâu sắc, rõ ràng bằng Markdown chuẩn (đoạn văn, danh sách gạch đầu dòng, nhấn mạnh).
- Kèm ít nhất 1–2 bảng dữ liệu (hasTable: true) nơi phù hợp.
- Nếu tài liệu nguồn có số liệu so sánh hoặc tỷ lệ %, gắn thêm biểu đồ (hasChart: true) với mảng data gồm 3–6 điểm để hiển thị bằng Recharts. Nếu KHÔNG có số liệu định lượng trong nguồn, đặt hasChart: false thay vì bịa số.`;

      const interaction = await runInteraction(ai, {
        system_instruction:
          'You are a senior research & strategy report writer. Produce structured, publication-ready reports with executive summaries, formatted tables, and strictly source-grounded chart datasets. Do not fabricate metrics.',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              subtitle: { type: 'string' },
              executiveSummary: { type: 'string' },
              sections: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    heading: { type: 'string' },
                    content: { type: 'string' },
                    hasTable: { type: 'boolean' },
                    table: {
                      type: 'object',
                      properties: {
                        caption: { type: 'string' },
                        headers: { type: 'array', items: { type: 'string' } },
                        rows: {
                          type: 'array',
                          items: { type: 'array', items: { type: 'string' } },
                        },
                      },
                      required: ['caption', 'headers', 'rows'],
                    },
                    hasChart: { type: 'boolean' },
                    chart: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        type: { type: 'string', enum: ['bar', 'line', 'area', 'pie'] },
                        unit: { type: 'string' },
                        primaryLabel: { type: 'string' },
                        data: {
                          type: 'array',
                          items: {
                            type: 'object',
                            properties: {
                              name: { type: 'string' },
                              value: { type: 'number' },
                            },
                            required: ['name', 'value'],
                          },
                        },
                      },
                      required: ['title', 'type', 'primaryLabel', 'data'],
                    },
                  },
                  required: ['heading', 'content', 'hasTable', 'hasChart'],
                },
              },
            },
            required: ['title', 'subtitle', 'executiveSummary', 'sections'],
          },
        },
        store: false,
      });

      const data = safeJsonParse<{
        title: string;
        subtitle: string;
        executiveSummary: string;
        sections: Array<{
          heading: string;
          content: string;
          hasTable: boolean;
          table?: { caption: string; headers: string[]; rows: string[][] };
          hasChart: boolean;
          chart?: {
            title: string;
            type: 'bar' | 'line' | 'area' | 'pie';
            unit?: string;
            primaryLabel: string;
            data: { name: string; value: number }[];
          };
        }>;
      }>(interaction.output_text, 'Không thể tạo báo cáo.');

      return res.json({
        title: data.title,
        subtitle: data.subtitle,
        executiveSummary: data.executiveSummary,
        sections: data.sections.map((s) => ({
          heading: s.heading,
          content: s.content,
          table: s.hasTable && s.table?.headers?.length ? s.table : undefined,
          chart: s.hasChart && s.chart?.data?.length ? s.chart : undefined,
        })),
      });
    } catch (err) {
      const normalized = normalizeAiError(err);
      return res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  });

  // 7. Quiz & Flashcard Maker
  const quizSchema = z.object({
    topic: z.string().min(2).max(500),
    sourceText: z.string().max(400000).optional().default(''),
    difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
    multipleChoiceCount: z.number().int().min(0).max(20).default(5),
    essayCount: z.number().int().min(0).max(10).default(2),
    flashcardCount: z.number().int().min(0).max(20).default(6),
    language: z.enum(['vi', 'en']).default('vi'),
  });

  app.post('/api/ai/quiz', async (req: Request, res: Response) => {
    try {
      const parsed = quizSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Cấu hình tạo đề kiểm tra không hợp lệ.' });
      }
      const {
        topic,
        sourceText,
        difficulty,
        multipleChoiceCount,
        essayCount,
        flashcardCount,
        language,
      } = parsed.data;
      const ai = getAiClient(req);
      const langLabel = language === 'vi' ? 'Tiếng Việt' : 'English';

      const prompt = `Tạo bộ câu hỏi học tập bằng ${langLabel} (mức độ khó: ${difficulty}).
Chủ đề: ${topic}
Số câu trắc nghiệm (4 phương án): ${multipleChoiceCount}
Số câu tự luận: ${essayCount}
Số thẻ Flashcards: ${flashcardCount}
${sourceText ? `\nTài liệu nguồn:\n${truncateContext(sourceText, 25000)}` : ''}

Quy tắc:
- Với trắc nghiệm, "correctAnswer" phải TRÙNG KHỚP HOÀN TOÀN với một trong các chuỗi trong mảng "options".
- Mọi câu hỏi đều phải có "explanation" rõ ràng giải thích vì sao đáp án đó đúng.
- Flashcard ngắn gọn, mặt trước là câu hỏi/khái niệm, mặt sau là định nghĩa/đáp án, kèm gợi ý ngắn nếu cần.`;

      const interaction = await runInteraction(ai, {
        system_instruction:
          'You are a rigorous instructional designer. Craft accurate assessment questions grounded in the provided material, with unambiguous correct answers and clear educational explanations.',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string', enum: ['multiple_choice', 'essay'] },
                    difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                    prompt: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctAnswer: { type: 'string' },
                    explanation: { type: 'string' },
                  },
                  required: ['type', 'difficulty', 'prompt', 'correctAnswer', 'explanation'],
                },
              },
              flashcards: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    front: { type: 'string' },
                    back: { type: 'string' },
                    hint: { type: 'string' },
                  },
                  required: ['front', 'back'],
                },
              },
            },
            required: ['title', 'questions', 'flashcards'],
          },
        },
        store: false,
      });

      const data = safeJsonParse<{ title: string; questions: unknown[]; flashcards: unknown[] }>(
        interaction.output_text,
        'Không thể tạo bộ câu hỏi.'
      );
      return res.json(data);
    } catch (err) {
      const normalized = normalizeAiError(err);
      return res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  });

  // 8. Content Studio (SSE Streaming)
  const contentStreamSchema = z.object({
    kind: z.enum(['article', 'promo', 'description', 'script', 'email', 'social', 'grammar']),
    prompt: z.string().min(3).max(12000),
    tone: z.string().max(150).default('Chuyên nghiệp & rõ ràng'),
    language: z.enum(['vi', 'en']).default('vi'),
    sourceText: z.string().max(400000).optional().default(''),
  });

  app.post('/api/ai/content-stream', async (req: Request, res: Response) => {
    const parsed = contentStreamSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Nội dung yêu cầu không hợp lệ.' });
    }

    const { kind, prompt, tone, language, sourceText } = parsed.data;
    const langLabel = language === 'vi' ? 'Tiếng Việt' : 'English';
    const kindGuide: Record<string, string> = {
      article: 'Viết bài viết chuyên sâu có tiêu đề hấp dẫn, mở bài, các đề mục rõ ràng và kết bài.',
      promo: 'Viết nội dung quảng bá thuyết phục làm nổi bật lợi ích thực tế, kêu gọi hành động tự nhiên (CTA).',
      description: 'Viết mô tả sản phẩm/dịch vụ súc tích, giàu thông tin và dễ quét nhanh.',
      script: 'Viết kịch bản thuyết trình/video có chia cảnh/phân đoạn, lời dẫn và gợi ý nhịp độ.',
      email: 'Viết email chuyên nghiệp gồm Tiêu đề (Subject), lời chào, nội dung trọng tâm và chữ ký.',
      social: 'Viết bài đăng mạng xã hội thu hút, bố cục thoáng, kèm gợi ý hashtag tinh tế ở cuối.',
      grammar: 'Biên tập ngữ pháp, chính tả, câu chữ mượt mà hơn và ghi chú ngắn các điểm đã chỉnh sửa ở cuối.',
    };

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const ai = getAiClient(req);
      const stream = await streamInteraction(
        ai,
        {
          system_instruction: `You are FORGE AI Content Studio. Produce crisp, authentic, publication-grade Markdown copy (no raw HTML) in ${langLabel}. Tone: ${tone}. ${kindGuide[kind]}`,
          input: `${prompt}${sourceText ? `\n\nTài liệu tham chiếu:\n${truncateContext(sourceText, 18000)}` : ''}`,
          store: false,
        },
        45000
      );

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          sendEvent({ delta: event.delta.text });
        }
      }
      sendEvent({ done: true });
      res.end();
    } catch (err) {
      const normalized = normalizeAiError(err);
      sendEvent({ error: normalized.message, code: normalized.code });
      res.end();
    }
  });

  // 9. AI Editor selection transformations
  const editorActionSchema = z.object({
    action: z.enum([
      'rewrite',
      'shorten',
      'expand',
      'tone',
      'fix_grammar',
      'to_list',
      'to_table',
      'explain',
      'translate',
    ]),
    selectedText: z.string().trim().min(1).max(120000),
    parameter: z.string().max(200).optional().default(''),
  });

  app.post('/api/ai/editor-action', async (req: Request, res: Response) => {
    try {
      const parsed = editorActionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Vui lòng chọn đoạn văn bản hợp lệ.' });
      }
      const { action, selectedText, parameter } = parsed.data;
      const ai = getAiClient(req);

      const prompts: Record<string, string> = {
        rewrite: 'Viết lại đoạn văn sau mạch lạc, chuyên nghiệp hơn mà vẫn giữ đúng thông tin gốc:',
        shorten: 'Rút gọn đoạn văn sau khoảng 40–50%, giữ trọn vẹn ý chính:',
        expand: 'Mở rộng và làm rõ ý cho đoạn văn sau bằng lập luận mạch lạc (không bịa số liệu):',
        tone: `Điều chỉnh giọng văn đoạn sau sang phong cách "${parameter || 'Chuyên nghiệp, trang trọng'}":`,
        fix_grammar: 'Sửa toàn bộ lỗi chính tả, ngữ pháp, dấu câu và diễn đạt lủng củng của đoạn sau:',
        to_list: 'Chuyển đoạn văn sau thành danh sách gạch đầu dòng ngắn gọn, dễ đọc:',
        to_table: 'Chuyển thông tin trong đoạn văn sau thành bảng Markdown rõ ràng:',
        explain: 'Giải thích dễ hiểu các khái niệm và ý nghĩa của đoạn văn sau:',
        translate: `Dịch chính xác đoạn văn sau sang ${parameter || 'English'}:`,
      };

      const interaction = await runInteraction(ai, {
        system_instruction:
          'You are a precision inline editorial engine. Return strictly the transformed text (or explanation if requested) in Markdown with zero conversational filler or meta commentary.',
        input: `${prompts[action]}\n\n"""\n${truncateContext(selectedText, 30000)}\n"""`,
        store: false,
      });

      const result = (interaction.output_text ?? '').trim();
      if (!result) {
        return res.status(502).json({ error: 'Không nhận được kết quả biên tập từ AI.' });
      }
      return res.json({ result });
    } catch (err) {
      const normalized = normalizeAiError(err);
      return res.status(normalized.status).json({ error: normalized.message, code: normalized.code });
    }
  });

  // Mount Vite middleware in dev or serve static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`FORGE AI server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FORGE AI server:', err);
  process.exit(1);
});
