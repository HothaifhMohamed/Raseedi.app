export interface VersionManifest {
  version: string;
  buildId: string;
  builtAt: string;
}

export interface AutoReloadCheckParams {
  targetKey: string;
  lastReloadedKey: string | null;
  nowMs: number;
  lastReloadTimestampMs: number | null;
  minIntervalMs?: number;
}

export function parseVersionManifest(data: unknown): VersionManifest | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const version = typeof record.version === 'string' ? record.version.trim() : '';
  const buildId = typeof record.buildId === 'string' ? record.buildId.trim() : '';
  const builtAt = typeof record.builtAt === 'string' ? record.builtAt.trim() : '';
  if (!buildId) return null;
  return {
    version: version || '1.0.0',
    buildId,
    builtAt,
  };
}

export function isNewerBuildAvailable(
  currentBuildId: string,
  remote: VersionManifest | null
): boolean {
  const current = currentBuildId.trim();
  const remoteId = remote?.buildId?.trim() || '';
  if (!current || !remoteId) return false;
  return current !== remoteId;
}

export const SESSION_RELOAD_FLAG_KEY = 'raseedi_session_reload_done_v1';
export const STARTUP_AUTO_RELOAD_WINDOW_MS = 6_000;

export interface UnifiedAutoReloadParams {
  alreadyReloadedInSession: boolean;
  hasUserInteracted: boolean;
  withinStartupWindow: boolean;
  isActivelyEditing?: boolean;
  isSlowOrSaveData?: boolean;
}

export type AutoReloadAction = 'reload' | 'banner';

export function isSlowOrSaveDataConnection(nav?: unknown): boolean {
  if (!nav || typeof nav !== 'object') return false;
  const conn = (nav as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!conn || typeof conn !== 'object') return false;
  if (conn.saveData === true) return true;
  if (typeof conn.effectiveType === 'string') {
    const et = conn.effectiveType.trim().toLowerCase();
    if (et === 'slow-2g' || et === '2g') return true;
  }
  return false;
}

export function decideAutoReloadAction(params: UnifiedAutoReloadParams): AutoReloadAction {
  // If a reload has already been performed in this session, never reload again -> show banner
  if (params.alreadyReloadedInSession) {
    return 'banner';
  }
  // If user interacted with the app -> show banner
  if (params.hasUserInteracted) {
    return 'banner';
  }
  // If user is actively typing or editing in an input/modal -> show banner
  if (params.isActivelyEditing) {
    return 'banner';
  }
  // If startup window expired (> 6s) -> show banner
  if (!params.withinStartupWindow) {
    return 'banner';
  }
  // If on slow connection or save-data -> show banner
  if (params.isSlowOrSaveData) {
    return 'banner';
  }
  return 'reload';
}

export function hasSessionReloadBeenPerformed(storage?: Storage | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(SESSION_RELOAD_FLAG_KEY) === 'true';
  } catch {
    return false;
  }
}

export function recordSessionReloadPerformed(storage?: Storage | null): void {
  if (!storage) return;
  try {
    storage.setItem(SESSION_RELOAD_FLAG_KEY, 'true');
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export function clearSessionReloadFlag(storage?: Storage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_RELOAD_FLAG_KEY);
  } catch {
    // Ignore
  }
}

export function shouldAttemptAutoReload(params: AutoReloadCheckParams): boolean {
  const target = params.targetKey.trim();
  if (!target) return false;
  if (params.lastReloadedKey && params.lastReloadedKey === target) {
    return false;
  }
  const minInterval = params.minIntervalMs ?? 15_000;
  if (
    typeof params.lastReloadTimestampMs === 'number' &&
    Number.isFinite(params.lastReloadTimestampMs) &&
    params.nowMs - params.lastReloadTimestampMs < minInterval
  ) {
    return false;
  }
  return true;
}

export function buildNoCacheUrl(path: string, nowMs: number = Date.now()): string {
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}t=${nowMs}`;
}

export interface ChunkRecoveryParams {
  nowMs: number;
  lastAttemptMs: number | null;
  isOnline: boolean;
  cooldownMs?: number;
}

const CHUNK_ERROR_PATTERNS = [
  'chunkloaderror',
  'loading chunk',
  'failed to fetch dynamically imported module',
  'importing a module script failed',
  'error loading dynamically imported module',
  'unable to preload css',
  'dynamically imported module',
];

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  let text = '';
  if (typeof error === 'string') {
    text = error;
  } else if (error instanceof Error) {
    text = `${error.name || ''} ${error.message || ''}`;
  } else if (typeof error === 'object') {
    const rec = error as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name : '';
    const message = typeof rec.message === 'string' ? rec.message : '';
    text = `${name} ${message}`;
  }
  const normalized = text.trim().toLowerCase();
  if (!normalized) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => normalized.includes(pattern));
}

export function shouldAttemptChunkRecoveryReload(params: ChunkRecoveryParams): boolean {
  if (!params.isOnline) return false;
  const cooldown = params.cooldownMs ?? 20_000;
  if (
    typeof params.lastAttemptMs === 'number' &&
    Number.isFinite(params.lastAttemptMs) &&
    params.nowMs - params.lastAttemptMs < cooldown
  ) {
    return false;
  }
  return true;
}

