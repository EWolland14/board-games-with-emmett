/**
 * Hybrid Cover Image Storage (IndexedDB + Project Folder `/api/covers`)
 * ---------------------------------------------------------------------
 * Every uploaded or fetched cover image is saved to BOTH:
 *   1. Browser IndexedDB (`emmetts_shelf_images_v1`) for instant offline rendering
 *   2. Project folder (`public/covers/<gameId>.webp` via `/api/covers/:gameId`)
 *      so covers survive reloads, browser switches, and Cloud Run deployments!
 */

const DB_NAME = 'emmetts_shelf_images_v1';
const DB_VERSION = 3;
const COVERS_STORE = 'covers';
const PHOTOS_STORE = 'play_photos';
const GAMEPLAY_STORE = 'gameplay_photos';

export interface StoredCoverRecord {
  gameId: string;
  thumbDataUrl: string;
  fullDataUrl: string;
  updatedAt: string;
  /** Non-null when also persisted to disk in `public/covers/` via `/api/covers`. */
  serverUrl?: string | null;
}

export interface StoredPhotoRecord {
  id: string;
  dataUrl: string;
  createdAt: string;
}

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i;

/** Accepts image files even when the OS/browser reports an empty MIME type. */
export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return IMAGE_EXT_REGEX.test(file.name);
}

function openImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(COVERS_STORE)) {
        db.createObjectStore(COVERS_STORE, { keyPath: 'gameId' });
      }
      if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
        db.createObjectStore(PHOTOS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(GAMEPLAY_STORE)) {
        db.createObjectStore(GAMEPLAY_STORE, { keyPath: 'gameId' });
      }
    };
    req.onblocked = () => {
      reject(new Error('IndexedDB upgrade blocked by another open tab. Close duplicate tabs and retry.'));
    };
    req.onsuccess = () => {
      const db = req.result;
      // Release connection cleanly if another tab upgrades the DB
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file as data URL.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('File read failed.'));
    reader.readAsDataURL(blob);
  });
}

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

    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    // Graceful fallback: store original dataUrl directly if browser canvas cannot transcode it
    const raw = await blobToDataUrl(blob);
    if (!raw.startsWith('data:image/')) {
      throw new Error('Unsupported image format (if using iPhone HEIC, export as JPG or PNG).');
    }
    return raw;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Uploads a cover data URL to the local/production server (`public/covers/<gameId>`). */
export async function syncCoverToServer(
  gameId: string,
  dataUrl: string
): Promise<string | null> {
  try {
    const resp = await fetch(`/api/covers/${encodeURIComponent(gameId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { url?: string };
    return json.url ?? null;
  } catch {
    return null;
  }
}

/** Reads the server/static cover manifest (`/api/covers` or `/covers/manifest.json`). */
export async function fetchServerCoverManifest(): Promise<Record<string, string>> {
  for (const endpoint of ['/api/covers', '/covers/manifest.json']) {
    try {
      const resp = await fetch(endpoint, { cache: 'no-cache' });
      if (resp.ok) {
        const data = (await resp.json()) as Record<string, string>;
        if (data && typeof data === 'object') return data;
      }
    } catch {
      // Try next fallback
    }
  }
  return {};
}

export async function saveCoverBlob(
  gameId: string,
  blob: Blob
): Promise<StoredCoverRecord> {
  const [thumbDataUrl, fullDataUrl] = await Promise.all([
    resizeImageToDataUrl(blob, 560, 0.86),
    resizeImageToDataUrl(blob, 1400, 0.9),
  ]);

  const updatedAt = new Date().toISOString();

  // Persist to disk in public/covers/ (best-effort; succeeds in local dev & Cloud Run)
  const serverUrl = await syncCoverToServer(gameId, fullDataUrl);

  const record: StoredCoverRecord = {
    gameId,
    thumbDataUrl,
    fullDataUrl,
    updatedAt,
    serverUrl,
  };

  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COVERS_STORE, 'readwrite');
      tx.objectStore(COVERS_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    // If disk save already succeeded, don't fail the upload just because IndexedDB was unavailable
    if (!serverUrl) {
      throw err;
    }
  }

  return record;
}

export async function fetchAndCacheCoverUrl(
  gameId: string,
  url: string
): Promise<StoredCoverRecord> {
  let blob: Blob | null = null;
  try {
    const proxied = await fetch(`/api/proxy?url=${encodeURIComponent(url)}`);
    if (proxied.ok) {
      const contentType = proxied.headers.get('content-type') || '';
      if (contentType.startsWith('image/')) {
        blob = await proxied.blob();
      }
    }
  } catch {
    // Fallback below
  }

  if (!blob) {
    const direct = await fetch(url);
    if (!direct.ok) throw new Error(`Image fetch failed (${direct.status})`);
    blob = await direct.blob();
  }

  return saveCoverBlob(gameId, blob);
}

export async function getCoverRecord(gameId: string): Promise<StoredCoverRecord | null> {
  try {
    const db = await openImageDb();
    const record = await new Promise<StoredCoverRecord | null>((resolve, reject) => {
      const tx = db.transaction(COVERS_STORE, 'readonly');
      const req = tx.objectStore(COVERS_STORE).get(gameId);
      req.onsuccess = () => resolve((req.result as StoredCoverRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

/**
 * Loads all saved covers by merging `public/covers/` (server/repo) and IndexedDB.
 * Automatically backs up any IndexedDB-only covers into `public/covers/` on load!
 */
export async function getAllCoverThumbnails(): Promise<Record<string, string>> {
  const [serverManifest, idbRecords] = await Promise.all([
    fetchServerCoverManifest(),
    (async (): Promise<StoredCoverRecord[]> => {
      try {
        const db = await openImageDb();
        const records = await new Promise<StoredCoverRecord[]>((resolve, reject) => {
          const tx = db.transaction(COVERS_STORE, 'readonly');
          const req = tx.objectStore(COVERS_STORE).getAll();
          req.onsuccess = () => resolve(req.result as StoredCoverRecord[]);
          req.onerror = () => reject(req.error);
        });
        db.close();
        return records;
      } catch {
        return [];
      }
    })(),
  ]);

  const merged: Record<string, string> = { ...serverManifest };
  for (const rec of idbRecords) {
    merged[rec.gameId] = rec.thumbDataUrl;
    // Automatically mirror any existing browser-only cover (like 7 Wonders: Architects) to public/covers/
    if (!serverManifest[rec.gameId] && rec.fullDataUrl?.startsWith('data:image/')) {
      syncCoverToServer(rec.gameId, rec.fullDataUrl).catch(() => {});
    }
  }
  return merged;
}

export async function deleteCoverRecord(gameId: string): Promise<void> {
  fetch(`/api/covers/${encodeURIComponent(gameId)}`, { method: 'DELETE' }).catch(() => {});
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COVERS_STORE, 'readwrite');
      tx.objectStore(COVERS_STORE).delete(gameId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal
  }
}

export async function savePlayPhotoBlob(blob: Blob): Promise<StoredPhotoRecord & { serverUrl?: string | null }> {
  const dataUrl = await resizeImageToDataUrl(blob, 1200, 0.84);
  const id = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  let serverUrl: string | null = null;
  try {
    const resp = await fetch(`/api/table-photos/${encodeURIComponent(id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { url?: string };
      serverUrl = json.url ?? null;
    }
  } catch {
    // Best-effort disk sync
  }

  const record: StoredPhotoRecord = {
    id,
    dataUrl,
    createdAt: new Date().toISOString(),
  };

  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PHOTOS_STORE, 'readwrite');
      tx.objectStore(PHOTOS_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    if (!serverUrl) throw err;
  }
  return { ...record, serverUrl };
}

export async function deletePlayPhotoBlob(photoId: string): Promise<void> {
  fetch(`/api/table-photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' }).catch(() => {});
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PHOTOS_STORE, 'readwrite');
      tx.objectStore(PHOTOS_STORE).delete(photoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal
  }
}

async function fetchServerTablePhotoManifest(): Promise<Record<string, string>> {
  for (const endpoint of ['/api/table-photos', '/table-photos/manifest.json']) {
    try {
      const resp = await fetch(endpoint, { cache: 'no-cache' });
      if (resp.ok) {
        const data = (await resp.json()) as Record<string, string>;
        if (data && typeof data === 'object') return data;
      }
    } catch {
      // Try next fallback
    }
  }
  return {};
}

export async function getAllPlayPhotos(): Promise<Record<string, string>> {
  const [serverManifest, idbMap] = await Promise.all([
    fetchServerTablePhotoManifest(),
    (async (): Promise<Record<string, string>> => {
      try {
        const db = await openImageDb();
        const map = await new Promise<Record<string, string>>((resolve, reject) => {
          const tx = db.transaction(PHOTOS_STORE, 'readonly');
          const req = tx.objectStore(PHOTOS_STORE).getAll();
          req.onsuccess = () => {
            const out: Record<string, string> = {};
            for (const rec of req.result as StoredPhotoRecord[]) {
              out[rec.id] = rec.dataUrl;
            }
            resolve(out);
          };
          req.onerror = () => reject(req.error);
        });
        db.close();
        return map;
      } catch {
        return {};
      }
    })(),
  ]);

  return { ...serverManifest, ...idbMap };
}

export async function clearAllCoverRecords(): Promise<void> {
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([COVERS_STORE, PHOTOS_STORE], 'readwrite');
      tx.objectStore(COVERS_STORE).clear();
      tx.objectStore(PHOTOS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal
  }
}


/** Fetches the preloaded / custom gameplay & pieces photos manifest (`/api/gameplay` or `/gameplay/manifest.json`). */
export async function fetchServerGameplayManifest(): Promise<Record<string, string>> {
  for (const endpoint of ['/api/gameplay', '/gameplay/manifest.json']) {
    try {
      const resp = await fetch(endpoint, { cache: 'no-cache' });
      if (resp.ok) {
        const data = (await resp.json()) as Record<string, string>;
        if (data && typeof data === 'object') return data;
      }
    } catch {
      // Try next fallback
    }
  }
  return {};
}

export async function getAllGameplayPhotos(): Promise<Record<string, string>> {
  const [serverManifest, idbRecords] = await Promise.all([
    fetchServerGameplayManifest(),
    (async (): Promise<{ gameId: string; dataUrl: string }[]> => {
      try {
        const db = await openImageDb();
        const records = await new Promise<{ gameId: string; dataUrl: string }[]>(
          (resolve, reject) => {
            const tx = db.transaction(GAMEPLAY_STORE, 'readonly');
            const req = tx.objectStore(GAMEPLAY_STORE).getAll();
            req.onsuccess = () => resolve(req.result as { gameId: string; dataUrl: string }[]);
            req.onerror = () => reject(req.error);
          }
        );
        db.close();
        return records;
      } catch {
        return [];
      }
    })(),
  ]);

  const merged: Record<string, string> = { ...serverManifest };
  for (const rec of idbRecords) {
    merged[rec.gameId] = rec.dataUrl;
  }
  return merged;
}

export async function saveGameplayBlob(
  gameId: string,
  blob: Blob
): Promise<{ dataUrl: string; serverUrl: string | null }> {
  const dataUrl = await resizeImageToDataUrl(blob, 1600, 0.88);
  let serverUrl: string | null = null;
  try {
    const resp = await fetch(`/api/gameplay/${encodeURIComponent(gameId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { url?: string };
      serverUrl = json.url ?? null;
    }
  } catch {
    // Best-effort disk sync
  }

  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(GAMEPLAY_STORE, 'readwrite');
      tx.objectStore(GAMEPLAY_STORE).put({
        gameId,
        dataUrl,
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    if (!serverUrl) throw err;
  }

  return { dataUrl, serverUrl };
}
