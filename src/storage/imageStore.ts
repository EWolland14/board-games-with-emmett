/**
 * IndexedDB Offline Image Cache
 * -----------------------------
 * Stores two compressed variants per game:
 *   - `thumbDataUrl`: resized & compressed (max 380px) for fast grid scrolling
 *   - `fullDataUrl`: high-res compressed (max 1200px) loaded on the Detail page
 *
 * Keeps localStorage small and ensures all uploaded or fetched covers render
 * reliably offline without broken hotlinks.
 */

const DB_NAME = 'emmetts_shelf_images_v1';
const DB_VERSION = 1;
const STORE_NAME = 'covers';

export interface StoredCoverRecord {
  gameId: string;
  thumbDataUrl: string;
  fullDataUrl: string;
  updatedAt: string;
}

function openImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'gameId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Resizes an image Blob/File via an offscreen canvas and returns a compressed data URL. */
async function resizeImageToDataUrl(
  blob: Blob,
  maxDimension: number,
  quality: number
): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.drawImage(img, 0, 0, width, height);

    // Prefer WebP when supported; fall back to JPEG
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Saves an uploaded or fetched image Blob into IndexedDB as thumb + full variants. */
export async function saveCoverBlob(
  gameId: string,
  blob: Blob
): Promise<StoredCoverRecord> {
  const [thumbDataUrl, fullDataUrl] = await Promise.all([
    resizeImageToDataUrl(blob, 380, 0.82),
    resizeImageToDataUrl(blob, 1200, 0.88),
  ]);

  const record: StoredCoverRecord = {
    gameId,
    thumbDataUrl,
    fullDataUrl,
    updatedAt: new Date().toISOString(),
  };

  const db = await openImageDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

/**
 * Fetches a remote image URL (using the local Vite proxy first to avoid CORS,
 * then falling back to direct fetch) and stores a local copy in IndexedDB.
 */
export async function fetchAndCacheCoverUrl(
  gameId: string,
  url: string
): Promise<StoredCoverRecord> {
  let blob: Blob | null = null;

  // 1. Try local Vite dev/preview proxy first so canvas resizing never hits CORS taint
  try {
    const proxied = await fetch(`/api/proxy?url=${encodeURIComponent(url)}`);
    if (proxied.ok) {
      const contentType = proxied.headers.get('content-type') || '';
      if (contentType.startsWith('image/')) {
        blob = await proxied.blob();
      }
    }
  } catch {
    // Proxy unavailable (e.g. static build); try direct fetch below
  }

  // 2. Fallback to direct fetch if CORS allows it
  if (!blob) {
    const direct = await fetch(url);
    if (!direct.ok) {
      throw new Error(`Image fetch failed (${direct.status})`);
    }
    blob = await direct.blob();
  }

  return saveCoverBlob(gameId, blob);
}

/** Reads a cached cover record for one game. */
export async function getCoverRecord(gameId: string): Promise<StoredCoverRecord | null> {
  try {
    const db = await openImageDb();
    const record = await new Promise<StoredCoverRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(gameId);
      req.onsuccess = () => resolve((req.result as StoredCoverRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

/** Loads all cached thumbnails as a map of gameId -> thumbDataUrl for fast grid display. */
export async function getAllCoverThumbnails(): Promise<Record<string, string>> {
  try {
    const db = await openImageDb();
    const map = await new Promise<Record<string, string>>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const result: Record<string, string> = {};
        for (const rec of req.result as StoredCoverRecord[]) {
          result[rec.gameId] = rec.thumbDataUrl;
        }
        resolve(result);
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    return map;
  } catch {
    return {};
  }
}

/** Removes a game's cached cover from IndexedDB. */
export async function deleteCoverRecord(gameId: string): Promise<void> {
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(gameId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal cleanup error
  }
}

/** Clears all cached cover images (used when resetting sample data). */
export async function clearAllCoverRecords(): Promise<void> {
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal
  }
}
