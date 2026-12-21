export type ModuleId =
  | 'dashboard'
  | 'documents'
  | 'slides'
  | 'reports'
  | 'quizzes'
  | 'content'
  | 'editor'
  | 'projects'
  | 'files'
  | 'ecosystem'
  | 'settings';

export type ThemeMode = 'dark' | 'light';

export interface UserPreferences {
  theme: ThemeMode;
  defaultLanguage: 'vi' | 'en';
  defaultTone: string;
  nexusUrl: string;
}

export interface Citation {
  title: string;
  url?: string;
  locationRef?: string;
}

export type ForgeOutputHint = 'report' | 'slides' | 'quiz' | 'study_guide';
export type EcosystemApp = 'nexus' | 'forge';
export type PacketStatus = 'pending' | 'accepted' | 'rejected';

export interface SharedPacket {
  id: string;
  ownerId: string;
  sourceApp: EcosystemApp;
  targetApp: EcosystemApp;
  status: PacketStatus;
  title: string;
  summary?: string;
  content?: string;
  forgeOutputHint?: ForgeOutputHint;
  artifactType?: string;
  citations: Citation[];
  createdAt: number | null;
}

export interface AuditLogEntry {
  id: string;
  ownerId: string;
  action: 'packet_accepted' | 'packet_rejected' | 'packet_sent';
  packetId: string;
  sourceApp: EcosystemApp;
  targetApp: EcosystemApp;
  detail?: string;
  createdAt: number | null;
}

export interface EcosystemConsent {
  enabled: boolean;
  updatedAt?: number | null;
}

export interface SendToNexusPayload {
  title: string;
  summary: string;
  content: string;
  artifactType: 'document' | 'report' | 'slides' | 'quiz' | 'study_guide';
  citations: Citation[];
}

export interface Project {
  id: string;
  title: string;
  description: string;
  tags: string[];
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface DocumentTableData {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface DocumentAnalysis {
  task: string;
  title: string;
  content: string;
  table?: DocumentTableData;
  citations?: string[];
  createdAt: number;
}

export interface ForgeDocument {
  id: string;
  projectId: string | null;
  name: string;
  mimeType: string;
  size: number;
  extractedText: string;
  summary: string;
  tags: string[];
  sourceImageUrl?: string;
  analyses: DocumentAnalysis[];
  citations?: Citation[];
  sourcePacketId?: string;
  createdAt: number;
  updatedAt: number;
}

export type SlideLayout =
  | 'title'
  | 'bullets'
  | 'two-column'
  | 'visual-right'
  | 'metrics'
  | 'quote'
  | 'timeline'
  | 'closing';

export type SlideVisualType = 'none' | 'svg-flow' | 'svg-grid' | 'chart' | 'image';

export interface SlideChartDatum {
  label: string;
  value: number;
}

export interface SlideDiagramNode {
  title: string;
  detail: string;
}

export interface SlideItem {
  id: string;
  layout: SlideLayout;
  title: string;
  subtitle?: string;
  bullets: string[];
  rightColumnTitle?: string;
  rightColumnBullets?: string[];
  metrics?: { value: string; label: string }[];
  speakerNotes: string;
  visualType: SlideVisualType;
  diagramNodes?: SlideDiagramNode[];
  chartData?: SlideChartDatum[];
  imagePrompt?: string;
  imageUrl?: string;
  accentOverride?: string;
}

export interface SlideOutlineItem {
  title: string;
  purpose: string;
  suggestedLayout: SlideLayout;
  keyPoints: string[];
  visualIdea: string;
}

export interface SlideTheme {
  id: string;
  name: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  secondaryAccent: string;
  isDark: boolean;
}

export interface Presentation {
  id: string;
  projectId: string | null;
  title: string;
  topic: string;
  audience: string;
  style: string;
  purpose: string;
  language: 'vi' | 'en';
  themeId: string;
  accentColor: string;
  fontSizeScale: number; // 0.85 to 1.2
  sourceDocumentIds: string[];
  citations?: Citation[];
  sourcePacketId?: string;
  slides: SlideItem[];
  createdAt: number;
  updatedAt: number;
}

export type ReportType = 'academic' | 'research' | 'project' | 'analysis' | 'study_guide';

export interface ReportTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface ReportChart {
  title: string;
  type: 'bar' | 'line' | 'area' | 'pie';
  unit?: string;
  data: { name: string; value: number; secondary?: number }[];
  primaryLabel: string;
  secondaryLabel?: string;
}

export interface ReportSection {
  id: string;
  heading: string;
  content: string;
  table?: ReportTable;
  chart?: ReportChart;
}

export interface ReportDoc {
  id: string;
  projectId: string | null;
  title: string;
  subtitle: string;
  reportType: ReportType;
  author: string;
  executiveSummary: string;
  language: 'vi' | 'en';
  sourceDocumentIds: string[];
  citations?: Citation[];
  sourcePacketId?: string;
  sections: ReportSection[];
  createdAt: number;
  updatedAt: number;
}

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export interface QuizQuestion {
  id: string;
  type: 'multiple_choice' | 'essay';
  difficulty: QuizDifficulty;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  hint?: string;
}

export interface QuizSet {
  id: string;
  projectId: string | null;
  title: string;
  topic: string;
  difficulty: QuizDifficulty;
  sourceDocumentIds: string[];
  citations?: Citation[];
  sourcePacketId?: string;
  questions: QuizQuestion[];
  flashcards: Flashcard[];
  bestScore?: { correct: number; total: number; takenAt: number };
  createdAt: number;
  updatedAt: number;
}

export type ContentKind =
  | 'article'
  | 'promo'
  | 'description'
  | 'script'
  | 'email'
  | 'social'
  | 'grammar';

export interface GeneratedContent {
  id: string;
  projectId: string | null;
  title: string;
  kind: ContentKind;
  tone: string;
  language: 'vi' | 'en';
  prompt: string;
  content: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ContentVersion {
  id: string;
  targetId: string;
  targetType: 'editor' | 'content' | 'document' | 'report';
  label: string;
  content: string;
  createdAt: number;
}

export interface EditorDraft {
  id: string;
  projectId: string | null;
  title: string;
  content: string;
  updatedAt: number;
}

export interface GenerationHistoryEntry {
  id: string;
  module: ModuleId;
  title: string;
  targetId?: string;
  action: string;
  summary: string;
  createdAt: number;
}

export interface WorkspaceBackup {
  schemaVersion: number;
  exportedAt: number;
  projects: Project[];
  documents: ForgeDocument[];
  presentations: Presentation[];
  reports: ReportDoc[];
  quizzes: QuizSet[];
  contents: GeneratedContent[];
  editorDrafts: EditorDraft[];
  versions: ContentVersion[];
  history: GenerationHistoryEntry[];
}

export interface HandoffPayload {
  target: ModuleId;
  documentIds?: string[];
  initialTitle?: string;
  initialText?: string;
  forgeOutputHint?: ForgeOutputHint;
  citations?: Citation[];
  sourcePacketId?: string;
  timestamp: number;
}
