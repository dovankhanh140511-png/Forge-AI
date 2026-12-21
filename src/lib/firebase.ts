import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

export const ECOSYSTEM_PROJECT_ID = 'sanguine-physics-j3x0l';
export const ECOSYSTEM_FIRESTORE_DB_ID =
  'ai-studio-nexusaiintellige-5c12c5e9-647c-4206-9757-a504567b585c';

const firebaseConfig = {
  projectId: ECOSYSTEM_PROJECT_ID,
  appId: '1:318029851256:web:ab01a9132463406dbcdb8d',
  apiKey: 'AIzaSyCua7pvfO2n-uPvKxxl3gkx_RFs_bpo8u0',
  authDomain: 'sanguine-physics-j3x0l.firebaseapp.com',
  firestoreDatabaseId: ECOSYSTEM_FIRESTORE_DB_ID,
  storageBucket: 'sanguine-physics-j3x0l.firebasestorage.app',
  messagingSenderId: '318029851256',
  measurementId: '',
  oAuthClientId: '318029851256-fh2q62d3seps0tpsl2rducdgpvtpooq6.apps.googleusercontent.com',
  recaptchaSiteKey: '',
};

const app = initializeApp(firebaseConfig);

// CRITICAL: Always pass the explicit shared ecosystem database ID to getFirestore
export const db = getFirestore(app, ECOSYSTEM_FIRESTORE_DB_ID);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreUserMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  let text = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) text = parsed.error;
  } catch {
    // Plain error message
  }
  const lower = text.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Không đủ quyền truy cập Firestore. Hãy kiểm tra tài khoản Google hoặc quy tắc bảo mật của dự án dùng chung.';
  }
  if (lower.includes('quota exceeded')) {
    return 'Đã vượt hạn mức miễn phí hàng ngày của Firestore (đặt lại vào nửa đêm giờ Thái Bình Dương).';
  }
  if (lower.includes('offline') || lower.includes('unavailable')) {
    return 'Không thể kết nối máy chủ Firestore. Vui lòng kiểm tra mạng hoặc cấu hình dự án.';
  }
  if (lower.includes('failed-precondition') || lower.includes('index')) {
    return 'Truy vấn Firestore đang thiếu composite index cần thiết trên cơ sở dữ liệu dùng chung.';
  }
  return text || 'Đã xảy ra lỗi khi thao tác với Firebase.';
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
