import type { ShelfDatabase } from '../types/models';
import { createSampleDatabase } from '../data/sampleData';

export const STORAGE_KEY = 'emmetts_board_game_shelf_v1';
export const SCHEMA_VERSION = 1;

/**
 * Loads the persisted ShelfDatabase from localStorage.
 * Seeds realistic sample data on first launch so the shelf works immediately.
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
    return {
      schemaVersion: parsed.schemaVersion ?? SCHEMA_VERSION,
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
      lastSavedAt: parsed.lastSavedAt ?? new Date().toISOString(),
    };
  } catch (err) {
    console.error('Failed to read localStorage, falling back to sample data:', err);
    return createSampleDatabase();
  }
}

/**
 * Persists the entire ShelfDatabase to localStorage.
 * Returns { ok, error } so the UI can warn the user if browser storage is full.
 */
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
