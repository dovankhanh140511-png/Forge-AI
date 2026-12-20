import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ContentVersion,
  EditorDraft,
  ForgeDocument,
  GeneratedContent,
  GenerationHistoryEntry,
  HandoffPayload,
  ModuleId,
  Presentation,
  Project,
  QuizSet,
  ReportDoc,
  UserPreferences,
  WorkspaceBackup,
} from '../types/forge';
import {
  clearAllWorkspaceData,
  deleteRecord,
  exportWorkspaceBackup,
  importWorkspaceBackup,
  loadAllWorkspace,
  loadPreferences,
  putRecord,
  savePreferences,
  uid,
} from '../lib/storage';
import { PROJECT_COLORS, SAMPLE_DOC_TEXT } from '../lib/themes';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info' | 'warning';
  text: string;
}

interface WorkspaceContextValue {
  ready: boolean;
  activeModule: ModuleId;
  setActiveModule: (m: ModuleId) => void;
  prefs: UserPreferences;
  updatePrefs: (patch: Partial<UserPreferences>) => void;
  toggleTheme: () => void;

  projects: Project[];
  documents: ForgeDocument[];
  presentations: Presentation[];
  reports: ReportDoc[];
  quizzes: QuizSet[];
  contents: GeneratedContent[];
  editorDrafts: EditorDraft[];
  versions: ContentVersion[];
  history: GenerationHistoryEntry[];

  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;

  saveProject: (p: Project) => Promise<void>;
  removeProject: (id: string) => Promise<void>;

  saveDocument: (d: ForgeDocument) => Promise<void>;
  removeDocument: (id: string) => Promise<void>;

  savePresentation: (p: Presentation) => Promise<void>;
  removePresentation: (id: string) => Promise<void>;

  saveReport: (r: ReportDoc) => Promise<void>;
  removeReport: (id: string) => Promise<void>;

  saveQuiz: (q: QuizSet) => Promise<void>;
  removeQuiz: (id: string) => Promise<void>;

  saveContent: (c: GeneratedContent) => Promise<void>;
  removeContent: (id: string) => Promise<void>;

  saveEditorDraft: (d: EditorDraft) => Promise<void>;
  removeEditorDraft: (id: string) => Promise<void>;

  saveVersion: (v: Omit<ContentVersion, 'id' | 'createdAt'>) => Promise<ContentVersion>;
  logHistory: (entry: Omit<GenerationHistoryEntry, 'id' | 'createdAt'>) => Promise<void>;

  handoff: HandoffPayload | null;
  sendToModule: (payload: Omit<HandoffPayload, 'timestamp'>) => void;
  consumeHandoff: () => void;

  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  toasts: ToastMessage[];
  notify: (kind: ToastMessage['kind'], text: string) => void;
  dismissToast: (id: string) => void;

  loadSampleWorkspace: () => Promise<void>;
  exportBackup: () => Promise<WorkspaceBackup>;
  importBackup: (backup: WorkspaceBackup) => Promise<void>;
  resetWorkspace: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [handoff, setHandoff] = useState<HandoffPayload | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [projects, setProjects] = useState<Project[]>([]);
  const [documents, setDocuments] = useState<ForgeDocument[]>([]);
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSet[]>([]);
  const [contents, setContents] = useState<GeneratedContent[]>([]);
  const [editorDrafts, setEditorDrafts] = useState<EditorDraft[]>([]);
  const [versions, setVersions] = useState<ContentVersion[]>([]);
  const [history, setHistory] = useState<GenerationHistoryEntry[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (kind: ToastMessage['kind'], text: string) => {
      const id = uid('toast');
      setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
      setTimeout(() => dismissToast(id), kind === 'error' ? 6500 : 3800);
    },
    [dismissToast]
  );

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    savePreferences(prefs);
  }, [prefs]);

  // Global keyboard shortcut Cmd/Ctrl + K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const reloadAll = useCallback(async () => {
    const data = await loadAllWorkspace();
    setProjects(data.projects);
    setDocuments(data.documents);
    setPresentations(data.presentations);
    setReports(data.reports);
    setQuizzes(data.quizzes);
    setContents(data.contents);
    setEditorDrafts(data.editorDrafts);
    setVersions(data.versions);
    setHistory(data.history);
  }, []);

  useEffect(() => {
    reloadAll()
      .catch(() => {
        notify('error', 'Không thể khởi tạo kho lưu trữ cục bộ IndexedDB.');
      })
      .finally(() => setReady(true));
  }, [reloadAll, notify]);

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleTheme = useCallback(() => {
    setPrefs((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const upsertLocal = <T extends { id: string; updatedAt?: number; createdAt?: number }>(
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    item: T
  ) => {
    setter((prev) => {
      const next = [item, ...prev.filter((x) => x.id !== item.id)];
      return next.sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0));
    });
  };

  const saveProject = useCallback(async (p: Project) => {
    await putRecord('projects', p);
    upsertLocal(setProjects, p);
  }, []);

  const removeProject = useCallback(async (id: string) => {
    await deleteRecord('projects', id);
    setProjects((prev) => prev.filter((x) => x.id !== id));
    setActiveProjectId((curr) => (curr === id ? null : curr));
  }, []);

  const saveDocument = useCallback(async (d: ForgeDocument) => {
    await putRecord('documents', d);
    upsertLocal(setDocuments, d);
  }, []);

  const removeDocument = useCallback(async (id: string) => {
    await deleteRecord('documents', id);
    setDocuments((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const savePresentation = useCallback(async (p: Presentation) => {
    await putRecord('presentations', p);
    upsertLocal(setPresentations, p);
  }, []);

  const removePresentation = useCallback(async (id: string) => {
    await deleteRecord('presentations', id);
    setPresentations((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const saveReport = useCallback(async (r: ReportDoc) => {
    await putRecord('reports', r);
    upsertLocal(setReports, r);
  }, []);

  const removeReport = useCallback(async (id: string) => {
    await deleteRecord('reports', id);
    setReports((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const saveQuiz = useCallback(async (q: QuizSet) => {
    await putRecord('quizzes', q);
    upsertLocal(setQuizzes, q);
  }, []);

  const removeQuiz = useCallback(async (id: string) => {
    await deleteRecord('quizzes', id);
    setQuizzes((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const saveContent = useCallback(async (c: GeneratedContent) => {
    await putRecord('contents', c);
    upsertLocal(setContents, c);
  }, []);

  const removeContent = useCallback(async (id: string) => {
    await deleteRecord('contents', id);
    setContents((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const saveEditorDraft = useCallback(async (d: EditorDraft) => {
    await putRecord('editorDrafts', d);
    upsertLocal(setEditorDrafts, d);
  }, []);

  const removeEditorDraft = useCallback(async (id: string) => {
    await deleteRecord('editorDrafts', id);
    setEditorDrafts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const saveVersion = useCallback(async (v: Omit<ContentVersion, 'id' | 'createdAt'>) => {
    const record: ContentVersion = {
      ...v,
      id: uid('ver'),
      createdAt: Date.now(),
    };
    await putRecord('versions', record);
    setVersions((prev) => [record, ...prev].slice(0, 100));
    return record;
  }, []);

  const logHistory = useCallback(async (entry: Omit<GenerationHistoryEntry, 'id' | 'createdAt'>) => {
    const record: GenerationHistoryEntry = {
      ...entry,
      id: uid('hist'),
      createdAt: Date.now(),
    };
    await putRecord('history', record);
    setHistory((prev) => [record, ...prev].slice(0, 120));
  }, []);

  const sendToModule = useCallback((payload: Omit<HandoffPayload, 'timestamp'>) => {
    setHandoff({ ...payload, timestamp: Date.now() });
    setActiveModule(payload.target);
  }, []);

  const consumeHandoff = useCallback(() => {
    setHandoff(null);
  }, []);

  const loadSampleWorkspace = useCallback(async () => {
    const now = Date.now();
    const projectId = uid('proj');
    const docId = uid('doc');

    const sampleProject: Project = {
      id: projectId,
      title: 'Nghiên cứu AI trong Giáo dục 2026',
      description: 'Tập hợp tài liệu khảo sát, bài thuyết trình tổng kết và bộ câu hỏi ôn tập mẫu.',
      tags: ['Nghiên cứu', 'Giáo dục', 'Mẫu'],
      color: PROJECT_COLORS[0],
      createdAt: now,
      updatedAt: now,
    };

    const sampleDoc: ForgeDocument = {
      id: docId,
      projectId,
      name: 'bao-cao-ai-giao-duc-2026.txt',
      mimeType: 'text/plain',
      size: new Blob([SAMPLE_DOC_TEXT]).size,
      extractedText: SAMPLE_DOC_TEXT,
      summary:
        'Báo cáo khảo sát 1.240 sinh viên và 185 giảng viên về ứng dụng AI tạo sinh năm 2026, nhấn mạnh mức giảm 42% thời gian soạn tài liệu cùng khuyến nghị kiểm chứng nguồn gốc.',
      tags: ['Khảo sát', 'Giáo dục', '2026'],
      analyses: [],
      createdAt: now,
      updatedAt: now,
    };

    const sampleDraft: EditorDraft = {
      id: uid('draft'),
      projectId,
      title: 'Ghi chú triển khai mô hình Nguồn kiểm chứng trước',
      content: `## Nguyên tắc triển khai\n\nMọi báo cáo và bài thuyết trình học thuật cần đi kèm dẫn chiếu trực tiếp về tài liệu nguồn thay vì dựa vào đoạn văn tự sinh thiếu kiểm chứng.\n\nBa ưu tiên hàng đầu trong học kỳ tới là chuẩn hóa tiêu chí đánh giá, hướng dẫn sinh viên kỹ năng biên tập phản biện và tổ chức nhiều buổi thuyết trình phân tích tình huống thực tế.`,
      updatedAt: now,
    };

    await saveProject(sampleProject);
    await saveDocument(sampleDoc);
    await saveEditorDraft(sampleDraft);
    await logHistory({
      module: 'documents',
      title: sampleDoc.name,
      targetId: sampleDoc.id,
      action: 'Nạp dữ liệu mẫu',
      summary: 'Đã khởi tạo dự án và tài liệu khảo sát mẫu để thử nghiệm nhanh.',
    });
    notify('success', 'Đã nạp dự án và tài liệu mẫu vào workspace.');
  }, [saveProject, saveDocument, saveEditorDraft, logHistory, notify]);

  const exportBackup = useCallback(() => exportWorkspaceBackup(), []);

  const importBackup = useCallback(
    async (backup: WorkspaceBackup) => {
      await importWorkspaceBackup(backup);
      await reloadAll();
      notify('success', 'Đã khôi phục dữ liệu từ tệp sao lưu.');
    },
    [reloadAll, notify]
  );

  const resetWorkspace = useCallback(async () => {
    await clearAllWorkspaceData();
    await reloadAll();
    setActiveProjectId(null);
    notify('info', 'Đã xóa toàn bộ dữ liệu cục bộ.');
  }, [reloadAll, notify]);

  return (
    <WorkspaceContext.Provider
      value={{
        ready,
        activeModule,
        setActiveModule,
        prefs,
        updatePrefs,
        toggleTheme,
        projects,
        documents,
        presentations,
        reports,
        quizzes,
        contents,
        editorDrafts,
        versions,
        history,
        activeProjectId,
        setActiveProjectId,
        saveProject,
        removeProject,
        saveDocument,
        removeDocument,
        savePresentation,
        removePresentation,
        saveReport,
        removeReport,
        saveQuiz,
        removeQuiz,
        saveContent,
        removeContent,
        saveEditorDraft,
        removeEditorDraft,
        saveVersion,
        logHistory,
        handoff,
        sendToModule,
        consumeHandoff,
        searchOpen,
        setSearchOpen,
        toasts,
        notify,
        dismissToast,
        loadSampleWorkspace,
        exportBackup,
        importBackup,
        resetWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
