export const BYOK_STORAGE_KEY = 'forge_ai_byok_gemini_key';

export function getStoredByokKey(): string {
  try {
    return (window.localStorage.getItem(BYOK_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setStoredByokKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(BYOK_STORAGE_KEY, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

export function getByokHeaders(explicitKey?: string): Record<string, string> {
  const key = (explicitKey ?? getStoredByokKey()).trim();
  return key ? { 'x-gemini-api-key': key } : {};
}

export async function testByokKey(apiKey: string): Promise<{
  ok: boolean;
  model?: string;
  latencyMs?: number;
  error?: string;
}> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng nhập API Key trước khi kiểm tra.' };
  }
  const res = await fetch('/api/ai/test-key', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-gemini-api-key': trimmed,
    },
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: (data as { error?: string }).error || `Kiểm tra thất bại (HTTP ${res.status}).`,
    };
  }
  return data as { ok: boolean; model?: string; latencyMs?: number };
}
