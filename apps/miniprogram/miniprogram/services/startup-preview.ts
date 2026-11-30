/**
 * A bounded presentation snapshot, never an authenticated runtime or permission store.
 * Only the previously verified production session may read it; credential rotation
 * and explicit denial invalidate it. No token, role, version or writable DTO is copied.
 */
export const STARTUP_PREVIEW_KEY = 'startupPreviewV1';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const TOKEN_BUFFER_MS = 2 * 60 * 1000;
export type PreviewFamily = { id: string; name: string; avatarUrl: string | null; timezone: string };
export type PreviewRow = { key: string; title: string; detail: string };
export type PreviewSection = { key: string; title: string; rows: PreviewRow[] };
export type StartupPreview = {
  version: 1; userId: string; family: PreviewFamily; familyCount: number;
  expiresAt: string; savedAt: number; scopeKey: string; sections: PreviewSection[];
};
function tokenExpiry(now: number): string {
  if (wx.getStorageSync('runtimeEnvironment') !== 'production' ||
      !wx.getStorageSync('accessToken')) return '';
  const expiresAt = wx.getStorageSync('tokenExpiresAt');
  if (typeof expiresAt !== 'string' || !(Date.parse(expiresAt) > now + TOKEN_BUFFER_MS)) return '';
  return expiresAt;
}
export function clearStartupPreview(): void {
  try { wx.removeStorageSync(STARTUP_PREVIEW_KEY); } catch { /* best effort */ }
}
export function readStartupPreview(now = Date.now()): StartupPreview | null {
  try {
    const raw = wx.getStorageSync(STARTUP_PREVIEW_KEY) as StartupPreview | null;
    const expiresAt = tokenExpiry(now);
    if (!raw || raw.version !== 1 || !expiresAt || raw.expiresAt !== expiresAt ||
        !raw.userId || !raw.family?.id || typeof raw.family.name !== 'string' ||
        typeof raw.family.timezone !== 'string' ||
        raw.family.id !== wx.getStorageSync('currentFamilyId') ||
        typeof raw.savedAt !== 'number' || raw.savedAt > now ||
        now - raw.savedAt > MAX_AGE_MS || !Array.isArray(raw.sections)) return null;
    return raw;
  } catch { return null; }
}
export function rememberStartupFamily(userId: string, family: PreviewFamily | null, familyCount: number, now = Date.now()): void {
  try {
    const expiresAt = tokenExpiry(now);
    if (!userId || !family || !expiresAt || family.id !== wx.getStorageSync('currentFamilyId')) {
      clearStartupPreview(); return;
    }
    const previous = readStartupPreview(now);
    const same = previous?.userId === userId && previous.family.id === family.id &&
      previous.family.timezone === family.timezone;
    // Keep the original section age; merely validating the family must not renew stale data.
    const value: StartupPreview = {
      version: 1, userId, family: { id: family.id, name: family.name, avatarUrl: family.avatarUrl || null, timezone: family.timezone },
      familyCount, expiresAt, savedAt: same && previous ? previous.savedAt : now,
      scopeKey: same && previous ? previous.scopeKey : '', sections: same && previous ? previous.sections : [],
    };
    wx.setStorageSync(STARTUP_PREVIEW_KEY, value);
  } catch { /* optional cache must never break bootstrap */ }
}
export function saveStartupSections(userId: string, familyId: string, scopeKey: string, sections: PreviewSection[], now = Date.now()): void {
  try {
    const previous = readStartupPreview(now);
    if (!previous || previous.userId !== userId || previous.family.id !== familyId || !scopeKey) return;
    const sanitized = sections.slice(0, 7).map(section => ({
      key: section.key, title: section.title,
      rows: section.rows.slice(0, 12).map(row => ({key: row.key, title: row.title, detail: row.detail})),
    }));
    wx.setStorageSync(STARTUP_PREVIEW_KEY, { ...previous, savedAt: now, scopeKey, sections: sanitized });
  } catch { /* optional cache */ }
}
