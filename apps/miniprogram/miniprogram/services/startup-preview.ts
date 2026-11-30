/**
 * A bounded presentation snapshot, never an authenticated runtime or permission store.
 * It may render while the last local WeChat session silently recovers its bearer.
 * A successful current user/family check must still precede any live access.
 * No bearer, role, version or writable DTO is copied.
 */
export const STARTUP_PREVIEW_KEY = 'startupPreviewV1';
export const STARTUP_PREVIEW_MAX_AGE_MS = 48 * 60 * 60 * 1000;
export type PreviewFamily = { id: string; name: string; avatarUrl: string | null; timezone: string };
export type PreviewRow = { key: string; title: string; detail: string };
export type PreviewSection = { key: string; title: string; rows: PreviewRow[] };
export type PreviewTab = 'events' | 'tasks';
export type TabPreview = { savedAt: number; scope: string; timezone: string; sections: PreviewSection[]; truncated: boolean };
export type StartupPreview = {
  version: 2; userId: string; family: PreviewFamily; familyCount: number;
  familySavedAt: number; savedAt: number; scopeKey: string; sections: PreviewSection[];
  tabs?: Partial<Record<PreviewTab, TabPreview>>;
};
const listeners = new Set<() => void>();
export function subscribeStartupPreviewInvalidation(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function hasLocalSession(): boolean {
  // Existence, not validity: an expired bearer is not authority. Explicit logout
  // removes these markers and the preview together. Never parse or extend a token.
  const token = wx.getStorageSync('accessToken');
  const expiry = wx.getStorageSync('tokenExpiresAt');
  return wx.getStorageSync('runtimeEnvironment') === 'production' &&
    typeof token === 'string' && !!token && typeof expiry === 'string' &&
    Number.isFinite(Date.parse(expiry));
}
function fresh(at: number, now: number): boolean {
  return Number.isFinite(at) && at <= now && now - at <= STARTUP_PREVIEW_MAX_AGE_MS;
}
export function isStartupPreviewDenied(code: string): boolean {
  return ['USER_DISABLED','UNAUTHORIZED','FORBIDDEN','HTTP_401','HTTP_403','SPACE_ACCESS_DENIED','RESOURCE_NOT_FOUND','USER_NOT_FOUND'].includes(code);
}
export function clearStartupPreview(): void {
  try { wx.removeStorageSync(STARTUP_PREVIEW_KEY); } catch { /* best effort */ }
  listeners.forEach(listener => { try { listener(); } catch { /* isolated page */ } });
}
export function readStartupPreview(now = Date.now()): StartupPreview | null {
  try {
    const raw = wx.getStorageSync(STARTUP_PREVIEW_KEY) as StartupPreview | null;
    if (!raw || raw.version !== 2 || !hasLocalSession() ||
        !raw.userId || !raw.family?.id || typeof raw.family.name !== 'string' ||
        typeof raw.family.timezone !== 'string' ||
        raw.family.id !== wx.getStorageSync('currentFamilyId') ||
        !fresh(raw.familySavedAt, now) || !Array.isArray(raw.sections)) return null;
    if (!fresh(raw.savedAt, now)) return { ...raw, scopeKey: '', sections: [] };
    return raw;
  } catch { return null; }
}
/** Clear already-rendered previews as soon as either authoritative response contradicts them. */
export function invalidateStartupPreviewForUser(userId: string, status: string): void {
  const preview = readStartupPreview();
  if (status === 'disabled' || (preview && preview.userId !== userId)) clearStartupPreview();
}
export function invalidateStartupPreviewForFamilies(families: { id: string }[]): void {
  const preview = readStartupPreview();
  if (preview && !families.some(family => family.id === preview.family.id)) clearStartupPreview();
}
/** Exact date matches show all summaries; across days only absolute-dated task summaries survive. */
export function selectStartupSections(preview: StartupPreview, scopeKey: string): PreviewSection[] {
  if (preview.scopeKey === scopeKey) return preview.sections;
  try {
    const oldKey = JSON.parse(preview.scopeKey);
    const nextKey = JSON.parse(scopeKey);
    if (!Array.isArray(oldKey) || !Array.isArray(nextKey) || oldKey.length !== 5 || nextKey.length !== 5 ||
        oldKey.slice(0, 3).some((part, i) => part !== nextKey[i])) return [];
    // Pending reminder selection and counts may be stale: label it explicitly.
    return preview.sections.filter(section => section.key === 'tasks')
      .map(section => ({ ...section, title: '上次同步的待办提醒' }));
  } catch { return []; }
}
export function rememberStartupFamily(userId: string, family: PreviewFamily | null, familyCount: number, now = Date.now()): void {
  try {
    if (!userId || !family || !hasLocalSession() || family.id !== wx.getStorageSync('currentFamilyId')) {
      clearStartupPreview(); return;
    }
    const previous = readStartupPreview(now);
    const same = previous?.userId === userId && previous.family.id === family.id &&
      previous.family.timezone === family.timezone;
    if (previous && !same) clearStartupPreview();
    // Family and section ages are separate: a successful family check cannot renew stale summaries.
    const value: StartupPreview = {
      version: 2, userId, family: { id: family.id, name: family.name, avatarUrl: family.avatarUrl || null, timezone: family.timezone },
      familyCount, familySavedAt: now, savedAt: same && previous ? previous.savedAt : 0,
      scopeKey: same && previous ? previous.scopeKey : '', sections: same && previous ? previous.sections : [],
      tabs: same && previous ? previous.tabs : undefined,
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

/** A separate age and exact filter/timezone per Tab; no cached IDs or versions. */
export function readTabStartupPreview(tab: PreviewTab, scope: string, timezone: string, now = Date.now()): TabPreview | null {
  const preview = readStartupPreview(now)?.tabs?.[tab];
  if (!preview || !fresh(preview.savedAt, now) || preview.scope !== scope ||
      preview.timezone !== timezone || !Array.isArray(preview.sections)) return null;
  return preview;
}
export function saveTabStartupPreview(tab: PreviewTab, userId: string, familyId: string, scope: string, timezone: string, sections: PreviewSection[], now = Date.now()): void {
  try {
    const previous = readStartupPreview(now);
    if (!previous || previous.userId !== userId || previous.family.id !== familyId || !scope || !timezone) return;
    let remaining = 150;
    let truncated = false;
    const safe: PreviewSection[] = [];
    for (const section of sections) {
      const rows = section.rows.slice(0, remaining).map((row, i) => ({
        key: String(i), title: row.title, detail: row.detail,
      }));
      if (section.rows.length > rows.length) truncated = true;
      if (rows.length) safe.push({ key: String(safe.length), title: section.title, rows });
      remaining -= rows.length;
    }
    wx.setStorageSync(STARTUP_PREVIEW_KEY, { ...previous, tabs: { ...previous.tabs,
      [tab]: { savedAt: now, scope, timezone, sections: safe, truncated } } });
  } catch { /* optional cache */ }
}
export function clearStartupSections(now = Date.now()): void {
  try {
    const previous = readStartupPreview(now);
    if (previous) wx.setStorageSync(STARTUP_PREVIEW_KEY, { ...previous, savedAt: 0, scopeKey: '', sections: [] });
  } catch { /* optional cache */ }
}
export function clearTabStartupPreview(tab: PreviewTab, now = Date.now()): void {
  try {
    const previous = readStartupPreview(now);
    if (!previous?.tabs) return;
    const tabs = { ...previous.tabs }; delete tabs[tab];
    wx.setStorageSync(STARTUP_PREVIEW_KEY, { ...previous, tabs });
  } catch { /* optional cache */ }
}
