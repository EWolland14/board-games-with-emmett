import type { ShelfDatabase } from '../types/models';
import { createSampleDatabase, DEFAULT_GAME_VIDEOS } from '../data/sampleData';

export const STORAGE_KEY = 'emmetts_board_game_shelf_v1';
export const AUTH_SESSION_KEY = 'emmetts_shelf_auth_session_v1';
export const LOCAL_CREDS_KEY = 'emmetts_shelf_local_creds_v1';
export const SCHEMA_VERSION = 9;

const FAKE_USER_IDS = new Set(['user-maya', 'user-liam', 'user-chloe']);
const FAKE_PLAYER_IDS = new Set(['player-maya', 'player-liam', 'player-chloe', 'player-sam']);
const FAKE_PLAY_IDS = new Set(['play-1', 'play-2', 'play-3']);
const FAKE_COMMENT_IDS = new Set(['msg-lounge-2']);

/** Simple deterministic local credential hash (not stored in exported profiles). */
function hashLocalSecret(username: string, secret: string): string {
  const input = `emmett-shelf:${username.trim().toLowerCase()}:${secret}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(16)}`;
}

export function saveAuthSession(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(
        AUTH_SESSION_KEY,
        JSON.stringify({ userId, savedAt: new Date().toISOString() })
      );
    } else {
      localStorage.removeItem(AUTH_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function readAuthSession(): string | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string };
    return typeof parsed?.userId === 'string' ? parsed.userId : null;
  } catch {
    return null;
  }
}

export function saveLocalCredential(username: string, password: string): void {
  try {
    const raw = localStorage.getItem(LOCAL_CREDS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[username.trim().toLowerCase()] = hashLocalSecret(username, password);
    localStorage.setItem(LOCAL_CREDS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function verifyLocalCredential(
  username: string,
  password: string,
  isOwnerAccount: boolean
): { ok: boolean; error?: string } {
  const uname = username.trim().toLowerCase();
  if (isOwnerAccount) {
    const expected = (import.meta.env.VITE_OWNER_PASSCODE || 'emmett-shelf').trim();
    if (password === expected) return { ok: true };
    return {
      ok: false,
      error:
        'Incorrect owner passcode. Sign in with Emmett’s Google account or enter the owner passcode.',
    };
  }

  try {
    const raw = localStorage.getItem(LOCAL_CREDS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    const stored = map[uname];
    if (!stored) {
      // Account created prior to v6 credential hashing — allow sign-in & upgrade hash if password provided
      if (password.length >= 6) {
        saveLocalCredential(uname, password);
      }
      return { ok: true };
    }
    if (stored === hashLocalSecret(uname, password)) {
      return { ok: true };
    }
    return { ok: false, error: 'Incorrect password for that username.' };
  } catch {
    return { ok: true };
  }
}

/**
 * Loads the persisted ShelfDatabase from localStorage.
 * - Fresh visit: `activeUserId` is `null` so new visitors are prompted to create an account
 *   or sign in with Google, and NEVER default into the owner account.
 * - Returning user: restores their saved session automatically for seamless auto-login.
 */
export function loadDatabase(): ShelfDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSampleDatabase();
      saveDatabase(seeded);
      return seeded;
    }

    const parsed = JSON.parse(raw) as Partial<ShelfDatabase>;
    if (!parsed || !Array.isArray(parsed.games)) {
      const seeded = createSampleDatabase();
      saveDatabase(seeded);
      return seeded;
    }

    const prevVersion = parsed.schemaVersion ?? 1;
    if (prevVersion < 3) {
      const fresh = createSampleDatabase();
      if (parsed.settings?.theme) fresh.settings.theme = parsed.settings.theme;
      saveDatabase(fresh);
      return fresh;
    }

    const fallback = createSampleDatabase();
    let users = Array.isArray(parsed.users) ? parsed.users : fallback.users;
    let players = Array.isArray(parsed.players) ? parsed.players : fallback.players;
    let plays = Array.isArray(parsed.plays) ? parsed.plays : [];
    let comments = Array.isArray(parsed.comments) ? parsed.comments : fallback.comments;
    let activeUserId =
      parsed.activeUserId !== undefined ? parsed.activeUserId : null;

    if (prevVersion < 4) {
      users = users.filter((u) => !FAKE_USER_IDS.has(u.id));
      if (users.length === 0) users = fallback.users;
      players = players.filter((p) => !FAKE_PLAYER_IDS.has(p.id));
      if (players.length === 0) players = fallback.players;
      plays = plays.filter((p) => !FAKE_PLAY_IDS.has(p.id));
      comments = comments.filter(
        (c) => !FAKE_COMMENT_IDS.has(c.id) && !FAKE_USER_IDS.has(c.userId)
      );
      if (activeUserId && FAKE_USER_IDS.has(activeUserId)) {
        activeUserId = null;
      }
    }

    // v6: Prevent non-owners who visited earlier builds from remaining auto-signed into @emmett
    const explicitSessionUserId = readAuthSession();
    if (prevVersion < 6) {
      if (explicitSessionUserId && users.some((u) => u.id === explicitSessionUserId)) {
        activeUserId = explicitSessionUserId;
      } else if (activeUserId === 'user-emmett') {
        activeUserId = null;
      } else if (activeUserId && users.some((u) => u.id === activeUserId)) {
        saveAuthSession(activeUserId);
      }
    } else if (explicitSessionUserId && users.some((u) => u.id === explicitSessionUserId)) {
      // Auto-login returning account from saved session
      activeUserId = explicitSessionUserId;
    } else if (activeUserId && !users.some((u) => u.id === activeUserId)) {
      activeUserId = null;
    }

    // Non-destructively attach curated Tutorial & Gameplay videos for v5+
    const games = parsed.games.map((g) => {
      const curated = DEFAULT_GAME_VIDEOS[g.id];
      if (!curated || prevVersion >= 5) return g;
      const existingLinks = Array.isArray(g.rulesLinks) ? g.rulesLinks : [];
      const existingUrls = new Set(existingLinks.map((l) => l.url));
      const existingIds = new Set(existingLinks.map((l) => l.id));
      const missing = curated.filter(
        (v) => !existingIds.has(v.id) && !existingUrls.has(v.url)
      );
      return missing.length > 0
        ? { ...g, rulesLinks: [...existingLinks, ...missing] }
        : g;
    });

    const upgraded: ShelfDatabase = {
      schemaVersion: SCHEMA_VERSION,
      games,
      players,
      plays,
      filterPresets: Array.isArray(parsed.filterPresets)
        ? parsed.filterPresets
        : fallback.filterPresets,
      settings: {
        ...fallback.settings,
        ...(parsed.settings ?? {}),
        lastUsedPlayerIds: (parsed.settings?.lastUsedPlayerIds ?? ['player-emmett']).filter(
          (id) => !FAKE_PLAYER_IDS.has(id)
        ),
      },
      users,
      communityRatings: [],
      communityPlayPhotos: Array.isArray(parsed.communityPlayPhotos)
        ? parsed.communityPlayPhotos
        : [],
      polls: Array.isArray(parsed.polls) ? parsed.polls : [],
      wantToPlay: Array.isArray(parsed.wantToPlay) ? parsed.wantToPlay : [],
      friendships: Array.isArray(parsed.friendships) ? parsed.friendships : [],
      rankings: Array.isArray(parsed.rankings) ? parsed.rankings : [],
      unplayedMarks: Array.isArray(parsed.unplayedMarks) ? parsed.unplayedMarks : [],
      comments,
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      activeUserId,
      lastSavedAt: parsed.lastSavedAt ?? new Date().toISOString(),
    };

    if (prevVersion < SCHEMA_VERSION) {
      saveDatabase(upgraded);
    }
    return upgraded;
  } catch (err) {
    console.error('Failed to read localStorage, falling back to Emmett shelf data:', err);
    return createSampleDatabase();
  }
}

export function saveDatabase(db: ShelfDatabase): { ok: boolean; error?: string } {
  try {
    const payload: ShelfDatabase = {
      ...db,
      schemaVersion: SCHEMA_VERSION,
      lastSavedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to save to localStorage (storage may be full).',
    };
  }
}
