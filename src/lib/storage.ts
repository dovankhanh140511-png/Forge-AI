import {
  ContentVersion,
  EditorDraft,
  ForgeDocument,
  GeneratedContent,
  GenerationHistoryEntry,
  Presentation,
  Project,
  QuizSet,
  ReportDoc,
  UserPreferences,
  WorkspaceBackup,
} from '../types/forge';

const DB_NAME = 'forge-ai-workspace-v1';
const DB_VERSION = 1;
const PREFS_KEY = 'forge-ai-prefs-v1';

const STORES = [
  'projects',
  'documents',
  'presentations',
  'reports',
  'quizzes',
  'contents',
  'editorDrafts',
  'versions',
  'history',
] as const;

export type StoreName = (typeof STORES)[number];

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  defaultLanguage: 'vi',
  defaultTone: 'Chuyên nghiệp & rõ ràng',
  nexusUrl: '',
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      defaultLanguage: parsed.defaultLanguage === 'en' ? 'en' : 'vi',
      defaultTone:
        typeof parsed.defaultTone === 'string' && parsed.defaultTone
          ? parsed.defaultTone
          : DEFAULT_PREFS.defaultTone,
      nexusUrl: typeof parsed.nexusUrl === 'string' ? parsed.nexusUrl : '',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues for preferences
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không thể mở IndexedDB'));
  });
  return dbPromise;
}

export async function getAllRecords<T extends { id: string }>(storeName: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error(`Lỗi đọc ${storeName}`));
  });
}

export async function putRecord<T extends { id: string }>(storeName: StoreName, record: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Lỗi lưu ${storeName}`));
  });
}

export async function deleteRecord(storeName: StoreName, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Lỗi xóa ${storeName}`));
  });
}

export async function clearStore(storeName: StoreName): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Lỗi làm sạch ${storeName}`));
  });
}

export async function loadAllWorkspace(): Promise<{
  projects: Project[];
  documents: ForgeDocument[];
  presentations: Presentation[];
  reports: ReportDoc[];
  quizzes: QuizSet[];
  contents: GeneratedContent[];
  editorDrafts: EditorDraft[];
  versions: ContentVersion[];
  history: GenerationHistoryEntry[];
}> {
  const [projects, documents, presentations, reports, quizzes, contents, editorDrafts, versions, history] =
    await Promise.all([
      getAllRecords<Project>('projects'),
      getAllRecords<ForgeDocument>('documents'),
      getAllRecords<Presentation>('presentations'),
      getAllRecords<ReportDoc>('reports'),
      getAllRecords<QuizSet>('quizzes'),
      getAllRecords<GeneratedContent>('contents'),
      getAllRecords<EditorDraft>('editorDrafts'),
      getAllRecords<ContentVersion>('versions'),
      getAllRecords<GenerationHistoryEntry>('history'),
    ]);

  return {
    projects: projects.sort((a, b) => b.updatedAt - a.updatedAt),
    documents: documents.sort((a, b) => b.updatedAt - a.updatedAt),
    presentations: presentations.sort((a, b) => b.updatedAt - a.updatedAt),
    reports: reports.sort((a, b) => b.updatedAt - a.updatedAt),
    quizzes: quizzes.sort((a, b) => b.updatedAt - a.updatedAt),
    contents: contents.sort((a, b) => b.updatedAt - a.updatedAt),
    editorDrafts: editorDrafts.sort((a, b) => b.updatedAt - a.updatedAt),
    versions: versions.sort((a, b) => b.createdAt - a.createdAt),
    history: history.sort((a, b) => b.createdAt - a.createdAt).slice(0, 120),
  };
}

export async function exportWorkspaceBackup(): Promise<WorkspaceBackup> {
  const data = await loadAllWorkspace();
  return {
    schemaVersion: 1,
    exportedAt: Date.now(),
    ...data,
  };
}

export async function importWorkspaceBackup(backup: WorkspaceBackup): Promise<void> {
  if (!backup || typeof backup !== 'object' || !Array.isArray(backup.projects)) {
    throw new Error('Tệp sao lưu không đúng định dạng FORGE AI.');
  }
  const pairs: Array<[StoreName, Array<{ id: string }>]> = [
    ['projects', backup.projects ?? []],
    ['documents', backup.documents ?? []],
    ['presentations', backup.presentations ?? []],
    ['reports', backup.reports ?? []],
    ['quizzes', backup.quizzes ?? []],
    ['contents', backup.contents ?? []],
    ['editorDrafts', backup.editorDrafts ?? []],
    ['versions', backup.versions ?? []],
    ['history', backup.history ?? []],
  ];
  for (const [store, items] of pairs) {
    for (const item of items) {
      if (item && typeof item.id === 'string') {
        await putRecord(store, item);
      }
    }
  }
}

export async function clearAllWorkspaceData(): Promise<void> {
  await Promise.all(STORES.map((s) => clearStore(s)));
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function estimateBytes(value: unknown): number {
  try {
    return new Blob([JSON.stringify(value)]).size;
  } catch {
    return 0;
  }
}
