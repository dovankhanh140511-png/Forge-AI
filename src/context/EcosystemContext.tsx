import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, formatFirestoreUserMessage, googleProvider } from '../lib/firebase';
import {
  decideIncomingPacket,
  getForgeToNexusConsent,
  loadRecentAuditLogs,
  sendLearningPacketToNexus,
  setForgeToNexusConsent,
  subscribePendingForgePackets,
} from '../lib/ecosystem';
import {
  AuditLogEntry,
  SendToNexusPayload,
  SharedPacket,
} from '../types/forge';
import { useWorkspace } from './WorkspaceContext';

interface EcosystemContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  pendingPackets: SharedPacket[];
  packetsLoading: boolean;
  packetsError: string | null;

  auditLogs: AuditLogEntry[];
  auditLoading: boolean;
  refreshAuditLogs: () => Promise<void>;

  consentEnabled: boolean;
  consentLoading: boolean;
  refreshConsent: () => Promise<boolean>;
  updateConsent: (enabled: boolean) => Promise<void>;

  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;

  acceptIncomingPacket: (packet: SharedPacket) => Promise<void>;
  rejectIncomingPacket: (packet: SharedPacket) => Promise<void>;

  sendModalPayload: SendToNexusPayload | null;
  openSendModal: (payload: SendToNexusPayload) => void;
  closeSendModal: () => void;
  confirmSendToNexus: (payload: SendToNexusPayload) => Promise<{ sent: boolean; reason?: 'consent_disabled' }>;
}

const EcosystemContext = createContext<EcosystemContextValue | null>(null);

export const EcosystemProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { notify } = useWorkspace();

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [pendingPackets, setPendingPackets] = useState<SharedPacket[]>([]);
  const [packetsLoading, setPacketsLoading] = useState(false);
  const [packetsError, setPacketsError] = useState<string | null>(null);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const [consentEnabled, setConsentEnabled] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);

  const [sendModalPayload, setSendModalPayload] = useState<SendToNexusPayload | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  // Live subscription to pending incoming packets (bounded limit 50, gated on authReady && uid)
  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setPendingPackets([]);
      setPacketsError(null);
      setPacketsLoading(false);
      setAuditLogs([]);
      setConsentEnabled(false);
      return;
    }

    setPacketsLoading(true);
    setPacketsError(null);
    const unsubscribe = subscribePendingForgePackets(
      uid,
      (items) => {
        setPendingPackets(items);
        setPacketsLoading(false);
        setPacketsError(null);
      },
      (err) => {
        setPacketsLoading(false);
        setPacketsError(formatFirestoreUserMessage(err));
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  const refreshConsent = useCallback(async (): Promise<boolean> => {
    if (!uid) {
      setConsentEnabled(false);
      return false;
    }
    setConsentLoading(true);
    try {
      const consent = await getForgeToNexusConsent(uid);
      setConsentEnabled(consent.enabled);
      return consent.enabled;
    } catch (err) {
      notify('error', formatFirestoreUserMessage(err));
      return false;
    } finally {
      setConsentLoading(false);
    }
  }, [uid, notify]);

  const refreshAuditLogs = useCallback(async (): Promise<void> => {
    if (!uid) {
      setAuditLogs([]);
      return;
    }
    setAuditLoading(true);
    try {
      const logs = await loadRecentAuditLogs(uid);
      setAuditLogs(logs);
    } catch (err) {
      notify('error', formatFirestoreUserMessage(err));
    } finally {
      setAuditLoading(false);
    }
  }, [uid, notify]);

  useEffect(() => {
    if (!authReady || !uid) return;
    void refreshConsent();
  }, [authReady, uid, refreshConsent]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      notify('success', 'Đã đăng nhập Google và kết nối hệ sinh thái AI.');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        return false;
      }
      if (msg.includes('unauthorized-domain')) {
        notify(
          'error',
          'Tên miền hiện tại chưa được thêm vào Authorized domains trong Firebase Console của dự án sanguine-physics-j3x0l.'
        );
      } else {
        notify('error', `Không thể đăng nhập Google: ${msg}`);
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, [notify]);

  const signOutUser = useCallback(async (): Promise<void> => {
    try {
      await signOut(auth);
      setPendingPackets([]);
      setAuditLogs([]);
      setConsentEnabled(false);
      notify('info', 'Đã đăng xuất khỏi tài khoản hệ sinh thái.');
    } catch {
      notify('error', 'Không thể đăng xuất lúc này.');
    }
  }, [notify]);

  const updateConsent = useCallback(
    async (enabled: boolean) => {
      if (!uid) {
        notify('warning', 'Vui lòng đăng nhập Google trước khi thay đổi quyền đồng thuận.');
        return;
      }
      setConsentLoading(true);
      try {
        await setForgeToNexusConsent(uid, enabled);
        setConsentEnabled(enabled);
        notify(
          'success',
          enabled
            ? 'Đã bật quyền gửi học liệu từ FORGE AI về NEXUS AI.'
            : 'Đã tắt quyền gửi học liệu về NEXUS AI.'
        );
      } catch (err) {
        notify('error', formatFirestoreUserMessage(err));
      } finally {
        setConsentLoading(false);
      }
    },
    [uid, notify]
  );

  const acceptIncomingPacket = useCallback(
    async (packet: SharedPacket) => {
      if (!uid) throw new Error('Chưa đăng nhập Google.');
      try {
        await decideIncomingPacket(uid, packet, 'accepted');
        setPendingPackets((prev) => prev.filter((p) => p.id !== packet.id));
        void refreshAuditLogs();
      } catch (err) {
        const message = formatFirestoreUserMessage(err);
        notify('error', message);
        throw new Error(message);
      }
    },
    [uid, notify, refreshAuditLogs]
  );

  const rejectIncomingPacket = useCallback(
    async (packet: SharedPacket) => {
      if (!uid) throw new Error('Chưa đăng nhập Google.');
      try {
        await decideIncomingPacket(uid, packet, 'rejected');
        setPendingPackets((prev) => prev.filter((p) => p.id !== packet.id));
        notify('info', `Đã từ chối gói tin "${packet.title}".`);
        void refreshAuditLogs();
      } catch (err) {
        notify('error', formatFirestoreUserMessage(err));
      }
    },
    [uid, notify, refreshAuditLogs]
  );

  const openSendModal = useCallback((payload: SendToNexusPayload) => {
    setSendModalPayload(payload);
  }, []);

  const closeSendModal = useCallback(() => {
    setSendModalPayload(null);
  }, []);

  const confirmSendToNexus = useCallback(
    async (payload: SendToNexusPayload) => {
      if (!uid) {
        notify('warning', 'Vui lòng đăng nhập Google để gửi học liệu về NEXUS AI.');
        return { sent: false, reason: 'consent_disabled' as const };
      }
      const res = await sendLearningPacketToNexus(uid, payload);
      if (!res.sent) {
        setConsentEnabled(false);
        return { sent: false, reason: 'consent_disabled' as const };
      }
      notify('success', `Đã gửi "${payload.title}" về NEXUS AI.`);
      void refreshAuditLogs();
      return { sent: true };
    },
    [uid, notify, refreshAuditLogs]
  );

  return (
    <EcosystemContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        pendingPackets,
        packetsLoading,
        packetsError,
        auditLogs,
        auditLoading,
        refreshAuditLogs,
        consentEnabled,
        consentLoading,
        refreshConsent,
        updateConsent,
        signInWithGoogle,
        signOutUser,
        acceptIncomingPacket,
        rejectIncomingPacket,
        sendModalPayload,
        openSendModal,
        closeSendModal,
        confirmSendToNexus,
      }}
    >
      {children}
    </EcosystemContext.Provider>
  );
};

export function useEcosystem(): EcosystemContextValue {
  const ctx = useContext(EcosystemContext);
  if (!ctx) throw new Error('useEcosystem must be used inside EcosystemProvider');
  return ctx;
}
