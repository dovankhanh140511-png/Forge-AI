import mammoth from 'mammoth';

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB

const ALLOWED_TEXT_EXT = new Set(['txt', 'md', 'csv', 'json']);
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export interface ParsedFileResult {
  name: string;
  mimeType: string;
  size: number;
  extractedText?: string;
  base64Data?: string;
  requiresAiExtraction: boolean;
  previewImageUrl?: string;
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

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp đã chọn.'));
    reader.readAsDataURL(file);
  });
}

export function readFileAsBase64(file: File): Promise<string> {
  return readFileAsDataUrl(file).then((dataUrl) => {
    const commaIdx = dataUrl.indexOf(',');
    return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  });
}

export async function parseUploadedFile(file: File): Promise<ParsedFileResult> {
  if (file.size === 0) {
    throw new Error('Tệp rỗng, vui lòng chọn tệp có nội dung.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Dung lượng tệp vượt quá giới hạn 12 MB.');
  }

  const ext = getExtension(file.name);

  if (ALLOWED_TEXT_EXT.has(ext) || file.type.startsWith('text/')) {
    const text = await file.text();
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

  if (ALLOWED_IMAGE_MIMES.has(file.type)) {
    const dataUrl = await readFileAsDataUrl(file);
    const base64Data = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
    return {
      name: file.name,
      mimeType: file.type,
      size: file.size,
      base64Data,
      previewImageUrl: dataUrl,
      requiresAiExtraction: true,
    };
  }

  throw new Error(
    'Định dạng tệp chưa được hỗ trợ. Vui lòng chọn PDF, DOCX, TXT, MD, CSV hoặc ảnh PNG/JPEG/WEBP.'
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
