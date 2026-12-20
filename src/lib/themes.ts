import { SlideTheme } from '../types/forge';

export const SLIDE_THEMES: SlideTheme[] = [
  {
    id: 'obsidian-cobalt',
    name: 'Obsidian Cobalt',
    bg: '#0E131D',
    surface: '#171E2E',
    text: '#F1F5F9',
    muted: '#94A3B8',
    accent: '#4F7CFF',
    secondaryAccent: '#2DD4BF',
    isDark: true,
  },
  {
    id: 'editorial-paper',
    name: 'Editorial Paper',
    bg: '#F8FAFC',
    surface: '#FFFFFF',
    text: '#0F172A',
    muted: '#475569',
    accent: '#2563EB',
    secondaryAccent: '#0D9488',
    isDark: false,
  },
  {
    id: 'graphite-emerald',
    name: 'Graphite Emerald',
    bg: '#101514',
    surface: '#17201E',
    text: '#ECFDF5',
    muted: '#9CA3AF',
    accent: '#10B981',
    secondaryAccent: '#38BDF8',
    isDark: true,
  },
  {
    id: 'slate-amber',
    name: 'Slate Amber',
    bg: '#13151B',
    surface: '#1E222B',
    text: '#F8FAFC',
    muted: '#94A3B8',
    accent: '#F59E0B',
    secondaryAccent: '#60A5FA',
    isDark: true,
  },
  {
    id: 'arctic-ink',
    name: 'Arctic Ink',
    bg: '#FFFFFF',
    surface: '#F1F5F9',
    text: '#09090B',
    muted: '#52525B',
    accent: '#18181B',
    secondaryAccent: '#2563EB',
    isDark: false,
  },
  {
    id: 'deep-indigo',
    name: 'Deep Indigo',
    bg: '#0F1226',
    surface: '#181D3A',
    text: '#EEF2FF',
    muted: '#A5B4FC',
    accent: '#818CF8',
    secondaryAccent: '#34D399',
    isDark: true,
  },
];

export function getSlideTheme(id: string): SlideTheme {
  return SLIDE_THEMES.find((t) => t.id === id) ?? SLIDE_THEMES[0];
}

export const PROJECT_COLORS = [
  '#4F7CFF',
  '#10B981',
  '#F59E0B',
  '#0EA5E9',
  '#EC4899',
  '#8B5CF6',
];

export const SAMPLE_DOC_TEXT = `BÁO CÁO NGHIÊN CỨU NGẮN: XU HƯỚNG ỨNG DỤNG AI TRONG GIÁO DỤC ĐẠI HỌC 2026

1. Bối cảnh và mục tiêu
Trong giai đoạn 2024–2026, trí tuệ nhân tạo tạo sinh (Generative AI) đã chuyển từ công cụ thử nghiệm cá nhân thành hạ tầng học tập tại nhiều trường đại học. Mục tiêu của nghiên cứu là đánh giá tác động thực tế đến năng suất học tập, chất lượng bài giảng và yêu cầu liêm chính học thuật.

2. Số liệu khảo sát chính (n = 1.240 sinh viên và 185 giảng viên)
- 78% sinh viên sử dụng AI để tóm tắt tài liệu đọc dài và hệ thống hóa kiến thức trước kỳ thi.
- 61% giảng viên ứng dụng công cụ số để tạo ngân hàng câu hỏi trắc nghiệm và đề cương bài giảng.
- Thời gian chuẩn bị tài liệu thuyết trình giảm trung bình 42%, từ 6,5 giờ xuống còn 3,8 giờ mỗi tuần.
- 69% người tham gia cho rằng kỹ năng đặt câu hỏi phản biện và kiểm chứng nguồn là năng lực quan trọng nhất.

3. Các thách thức nổi bật
- Nguy cơ lệ thuộc vào bản nháp do AI sinh ra mà thiếu kiểm chứng số liệu gốc.
- Thiếu tiêu chí đánh giá rõ ràng khi sinh viên nộp bài có sử dụng công cụ hỗ trợ.
- Chênh lệch năng lực khai thác công cụ số giữa các khoa kỹ thuật và khoa xã hội.

4. Khuyến nghị triển khai
- Áp dụng mô hình "Nguồn kiểm chứng trước": mọi bài báo cáo và slide đều phải truy vết được về tài liệu gốc.
- Đào tạo kỹ năng biên tập phản biện thay vì chỉ cấm đoán công cụ.
- Chuyển dần hình thức kiểm tra sang bài tập dự án, thuyết trình và phân tích tình huống thực tế.`;
