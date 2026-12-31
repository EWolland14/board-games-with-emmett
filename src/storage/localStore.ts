import type { ShelfDatabase } from '../types/models';
import { createSampleDatabase } from '../data/sampleData';

export const STORAGE_KEY = 'emmetts_board_game_shelf_v1';
export const SCHEMA_VERSION = 2;

/**
 * Loads the persisted ShelfDatabase from localStorage and upgrades older schemas
 * non-destructively so Phase 1 collections smoothly gain plays & community collections.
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

    const fallback = createSampleDatabase();
    const isUpgradingFromV1 = (parsed.schemaVersion ?? 1) < 2;

    const merged: ShelfDatabase = {
      schemaVersion: SCHEMA_VERSION,
      games: parsed.games,
      players: Array.isArray(parsed.players) ? parsed.players : fallback.players,
      plays:
        Array.isArray(parsed.plays) && (parsed.plays.length > 0 || !isUpgradingFromV1)
          ? parsed.plays
          : fallback.plays,
      filterPresets:
        Array.isArray(parsed.filterPresets) && parsed.filterPresets.length > 0
          ? parsed.filterPresets
          : fallback.filterPresets,
      settings: {
        ...fallback.settings,
        ...(parsed.settings ?? {}),
      },
      users: Array.isArray(parsed.users) ? parsed.users : fallback.users,
      communityRatings: Array.isArray(parsed.communityRatings)
        ? parsed.communityRatings
        : fallback.communityRatings,
      comments: Array.isArray(parsed.comments) ? parsed.comments : fallback.comments,
      reports: Array.isArray(parsed.reports) ? parsed.reports : fallback.reports,
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : fallback.notifications,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      activeUserId:
        parsed.activeUserId !== undefined ? parsed.activeUserId : fallback.activeUserId,
      lastSavedAt: parsed.lastSavedAt ?? new Date().toISOString(),
    };

    if (isUpgradingFromV1) {
      saveDatabase(merged);
    }
    return merged;
  } catch (err) {
    console.error('Failed to read localStorage, falling back to sample data:', err);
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
