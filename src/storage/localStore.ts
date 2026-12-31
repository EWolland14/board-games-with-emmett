import type { ShelfDatabase } from '../types/models';
import { createSampleDatabase } from '../data/sampleData';

export const STORAGE_KEY = 'emmetts_board_game_shelf_v1';
export const SCHEMA_VERSION = 3;

/**
 * Loads the persisted ShelfDatabase from localStorage.
 * Automatically upgrades earlier demo-catalog v1/v2 data to Emmett's real 13-game shelf (v3).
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

    // Migrate old v1/v2 placeholder demo data to Emmett's real 13 games seamlessly
    if ((parsed.schemaVersion ?? 1) < SCHEMA_VERSION) {
      const fresh = createSampleDatabase();
      if (parsed.settings?.theme) {
        fresh.settings.theme = parsed.settings.theme;
      }
      saveDatabase(fresh);
      return fresh;
    }

    const fallback = createSampleDatabase();
    return {
      schemaVersion: SCHEMA_VERSION,
      games: parsed.games,
      players: Array.isArray(parsed.players) ? parsed.players : fallback.players,
      plays: Array.isArray(parsed.plays) ? parsed.plays : [],
      filterPresets: Array.isArray(parsed.filterPresets)
        ? parsed.filterPresets
        : fallback.filterPresets,
      settings: {
        ...fallback.settings,
        ...(parsed.settings ?? {}),
      },
      users: Array.isArray(parsed.users) ? parsed.users : fallback.users,
      communityRatings: [],
      comments: Array.isArray(parsed.comments) ? parsed.comments : fallback.comments,
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      activeUserId:
        parsed.activeUserId !== undefined ? parsed.activeUserId : fallback.activeUserId,
      lastSavedAt: parsed.lastSavedAt ?? new Date().toISOString(),
    };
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
