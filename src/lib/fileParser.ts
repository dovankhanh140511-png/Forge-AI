import mammoth from 'mammoth';

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB for docs/PDF
export const MAX_IMAGE_RAW_BYTES = 25 * 1024 * 1024; // 25 MB before client resize/compress

const ALLOWED_TEXT_EXT = new Set(['txt', 'md', 'csv', 'json']);
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg']);

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};

export interface ParsedFileResult {
  name: string;
  mimeType: string;
  size: number;
  extractedText?: string;
  base64Data?: string;
  requiresAiExtraction: boolean;
  previewImageUrl?: string;
}

export interface NormalizedImageResult {
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  base64Data: string;
  width: number;
  height: number;
  byteSize: number;
  filename: string;
}

export function getExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() ?? '' : '';
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 120) || 'forge-export';
}

export function normalizeImageMime(mime: string, filename = ''): string {
  const lower = (mime || '').toLowerCase().split(';')[0].trim();
  if (lower === 'image/jpg' || lower === 'image/pjpeg') return 'image/jpeg';
  if (lower === 'image/x-png') return 'image/png';
  if (lower.startsWith('image/')) return lower;
  const ext = getExtension(filename);
  return EXT_TO_MIME[ext] ?? '';
}

export function isImageFile(file: File): boolean {
  const norm = normalizeImageMime(file.type, file.name);
  if (norm.startsWith('image/')) return true;
  return IMAGE_EXTENSIONS.has(getExtension(file.name));
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const timer = window.setTimeout(() => {
      try {
        reader.abort();
      } catch {
        // ignore
      }
      reject(new Error('Đọc tệp quá thời gian cho phép. Vui lòng thử lại.'));
    }, 10000);
    reader.onload = () => {
      window.clearTimeout(timer);
      resolve(String(reader.result ?? ''));
    };
    reader.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Không thể đọc tệp đã chọn.'));
    };
    reader.readAsDataURL(file);
  });
}

export function readFileAsBase64(file: File): Promise<string> {
  return readFileAsDataUrl(file).then((dataUrl) => {
    const commaIdx = dataUrl.indexOf(',');
    return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  });
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      reject(
        new Error(
          'Quá thời gian giải mã hình ảnh. Vui lòng thử ảnh định dạng PNG, JPG hoặc WEBP.'
        )
      );
    }, 10000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(
        new Error(
          'Trình duyệt không thể giải mã tệp ảnh này (có thể ảnh hỏng hoặc định dạng HEIC/RAW chưa được hỗ trợ). Vui lòng dùng PNG, JPG hoặc WEBP.'
        )
      );
    };
    img.src = src;
  });
}

/**
 * Resizes and re-encodes any browser-decodable image (including pasted screenshots,
 * oversized camera photos, GIF, BMP, AVIF, SVG) into a crisp, AI- & PPTX-compatible
 * PNG/JPEG/WEBP data URL within safe byte & pixel budgets.
 */
export async function normalizeImageFile(
  file: File,
  options?: {
    maxDimension?: number;
    maxBytes?: number;
  }
): Promise<NormalizedImageResult> {
  if (file.size === 0) {
    throw new Error('Tệp ảnh rỗng, vui lòng chọn hoặc dán ảnh hợp lệ.');
  }
  if (file.size > MAX_IMAGE_RAW_BYTES) {
    throw new Error('Dung lượng ảnh gốc vượt quá 25 MB. Vui lòng chọn ảnh nhỏ hơn.');
  }

  const maxDim = options?.maxDimension ?? 2048;
  const maxBytes = options?.maxBytes ?? 3.5 * 1024 * 1024;
  const detectedMime = normalizeImageMime(file.type, file.name);
  const baseName = file.name && file.name !== 'image.png' ? file.name : makePastedImageName(detectedMime || 'image/png');

  let objectUrl = '';
  let img: HTMLImageElement;
  try {
    objectUrl = URL.createObjectURL(file);
    img = await loadImageElement(objectUrl);
  } catch {
    // Fallback to Data URL for special blob/SVG cases
    const rawUrl = await readFileAsDataUrl(file);
    img = await loadImageElement(rawUrl);
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }

  const origW = img.naturalWidth || img.width || 1280;
  const origH = img.naturalHeight || img.height || 720;
  const scale = Math.min(1, maxDim / Math.max(origW, origH));
  const width = Math.max(1, Math.round(origW * scale));
  const height = Math.max(1, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý khung hình ảnh (Canvas).');
  }

  const preferPng = detectedMime === 'image/png' || detectedMime === 'image/svg+xml';
  if (!preferPng) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  let chosenMime: 'image/png' | 'image/jpeg' | 'image/webp' = preferPng ? 'image/png' : 'image/jpeg';
  let dataUrl = canvas.toDataURL(chosenMime, chosenMime === 'image/png' ? undefined : 0.88);
  let byteSize = estimateBase64Bytes(dataUrl);

  // If PNG is too heavy (e.g. high-res screenshot), re-encode as WEBP or JPEG
  if (byteSize > maxBytes && chosenMime === 'image/png') {
    const webpUrl = canvas.toDataURL('image/webp', 0.88);
    if (webpUrl.startsWith('data:image/webp') && estimateBase64Bytes(webpUrl) <= maxBytes) {
      chosenMime = 'image/webp';
      dataUrl = webpUrl;
      byteSize = estimateBase64Bytes(webpUrl);
    } else {
      // Composite over white background before JPEG encoding
      const jpgCanvas = document.createElement('canvas');
      jpgCanvas.width = width;
      jpgCanvas.height = height;
      const jpgCtx = jpgCanvas.getContext('2d');
      if (jpgCtx) {
        jpgCtx.fillStyle = '#FFFFFF';
        jpgCtx.fillRect(0, 0, width, height);
        jpgCtx.drawImage(canvas, 0, 0);
        chosenMime = 'image/jpeg';
        dataUrl = jpgCanvas.toDataURL('image/jpeg', 0.86);
        byteSize = estimateBase64Bytes(dataUrl);
      }
    }
  }

  // Step down JPEG/WEBP quality if still oversized
  if (byteSize > maxBytes) {
    const targetMime: 'image/jpeg' | 'image/webp' = chosenMime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    for (const q of [0.8, 0.72, 0.62, 0.5]) {
      const candidate = canvas.toDataURL(targetMime, q);
      const sz = estimateBase64Bytes(candidate);
      dataUrl = candidate;
      byteSize = sz;
      chosenMime = targetMime;
      if (sz <= maxBytes) break;
    }
  }

  const commaIdx = dataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

  const finalExt = chosenMime === 'image/png' ? 'png' : chosenMime === 'image/webp' ? 'webp' : 'jpg';
  const cleanName = baseName.includes('.') ? baseName : `${baseName}.${finalExt}`;

  return {
    dataUrl,
    mimeType: chosenMime,
    base64Data,
    width,
    height,
    byteSize,
    filename: cleanName,
  };
}

export function makePastedImageName(mime = 'image/png'): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png';
  return `anh-dan-${stamp}.${ext}`;
}

/**
 * Extracts image files from a ClipboardEvent's clipboardData without duplicates.
 */
export function extractImagesFromClipboardData(data: DataTransfer | null): File[] {
  if (!data) return [];
  const collected: File[] = [];

  if (data.items && data.items.length > 0) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== 'file') continue;
      const f = item.getAsFile();
      if (!f) continue;
      if (item.type.startsWith('image/') || isImageFile(f)) {
        const mime = normalizeImageMime(f.type || item.type, f.name) || 'image/png';
        const named =
          f.name && f.name !== 'image.png'
            ? f
            : new File([f], makePastedImageName(mime), { type: mime, lastModified: Date.now() });
        collected.push(named);
      }
    }
  }

  if (collected.length === 0 && data.files && data.files.length > 0) {
    for (const f of Array.from(data.files)) {
      if (isImageFile(f)) {
        const mime = normalizeImageMime(f.type, f.name) || 'image/png';
        const named =
          f.name && f.name !== 'image.png'
            ? f
            : new File([f], makePastedImageName(mime), { type: mime, lastModified: Date.now() });
        collected.push(named);
      }
    }
  }

  return collected;
}

/**
 * Reads image files directly via navigator.clipboard.read() for button-triggered paste.
 */
export async function readImagesFromNavigatorClipboard(): Promise<File[]> {
  if (typeof navigator === 'undefined' || !navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
    throw Object.assign(
      new Error('Trình duyệt không hỗ trợ đọc ảnh qua nút bấm. Hãy nhấn Ctrl+V (hoặc Cmd+V) để dán ảnh.'),
      { code: 'CLIPBOARD_UNSUPPORTED' }
    );
  }

  let items: ClipboardItems;
  try {
    items = await navigator.clipboard.read();
  } catch {
    throw Object.assign(
      new Error('Trình duyệt chưa cấp quyền đọc clipboard qua nút bấm. Hãy nhấn Ctrl+V (hoặc Cmd+V) để dán trực tiếp.'),
      { code: 'CLIPBOARD_DENIED' }
    );
  }

  const files: File[] = [];
  for (const item of items) {
    const imgType = item.types.find((t) => t.startsWith('image/'));
    if (!imgType) continue;
    const blob = await item.getType(imgType);
    const mime = normalizeImageMime(imgType) || 'image/png';
    files.push(new File([blob], makePastedImageName(mime), { type: mime, lastModified: Date.now() }));
  }

  if (files.length === 0) {
    throw Object.assign(
      new Error('Không tìm thấy hình ảnh trong clipboard. Hãy sao chép ảnh trước hoặc chụp màn hình rồi dán lại.'),
      { code: 'CLIPBOARD_EMPTY' }
    );
  }

  return files;
}

export function compactContextText(text: string, maxChars = 55000): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars)}\n\n[...Đã rút gọn bớt phần nội dung dài để phù hợp giới hạn xử lý AI...]`;
}

export async function parseUploadedFile(file: File): Promise<ParsedFileResult> {
  if (file.size === 0) {
    throw new Error('Tệp rỗng, vui lòng chọn tệp có nội dung.');
  }

  if (isImageFile(file)) {
    const normalized = await normalizeImageFile(file, {
      maxDimension: 2048,
      maxBytes: 3.5 * 1024 * 1024,
    });
    return {
      name: normalized.filename,
      mimeType: normalized.mimeType,
      size: normalized.byteSize,
      base64Data: normalized.base64Data,
      previewImageUrl: normalized.dataUrl,
      requiresAiExtraction: true,
    };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Dung lượng tệp vượt quá giới hạn 12 MB.');
  }

  const ext = getExtension(file.name);

  if (ALLOWED_TEXT_EXT.has(ext) || file.type.startsWith('text/')) {
    const text = await file.text();
    if (!text.trim()) {
      throw new Error('Tệp văn bản không có nội dung.');
    }
    return {
      name: file.name,
      mimeType: file.type || 'text/plain',
      size: file.size,
      extractedText: text.slice(0, 150000),
      requiresAiExtraction: false,
    };
  }

  if (
    ext === 'docx' ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = (result.value ?? '').trim();
    if (!text) {
      throw new Error('Không tìm thấy văn bản trong tệp DOCX này.');
    }
    return {
      name: file.name,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: file.size,
      extractedText: text.slice(0, 150000),
      requiresAiExtraction: false,
    };
  }

  if (ext === 'pdf' || file.type === 'application/pdf') {
    const base64Data = await readFileAsBase64(file);
    return {
      name: file.name,
      mimeType: 'application/pdf',
      size: file.size,
      base64Data,
      requiresAiExtraction: true,
    };
  }

  throw new Error(
    'Định dạng tệp chưa được hỗ trợ. Vui lòng chọn PDF, DOCX, TXT, MD, CSV hoặc ảnh PNG/JPG/WEBP/GIF/BMP.'
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} giờ trước`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(ts).toLocaleDateString('vi-VN');
}
