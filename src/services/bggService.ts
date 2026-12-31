/**
 * BoardGameGeek XML API v2 + Cover Image Resolver
 * -----------------------------------------------
 * Lookup order for covers:
 *   1. BGG ID -> BGG XML API (`thumbnail` & `image` fields)
 *   2. No BGG ID -> BGG search by title & year (returns top matches for explicit user pick)
 *   3. Publisher / product page URL -> extracts `og:image` / `twitter:image` via local proxy
 *   4. Placeholder fallback (never blocks adding a game)
 *
 * Respects BGG API etiquette:
 *   - Enforces a minimum 1,200 ms spacing between requests
 *   - Caches parsed BGG XML responses in localStorage
 *   - Handles HTTP 202 ("queued") by retrying after a short delay
 *   - Only executes when navigator.onLine is true
 */

import { fetchAndCacheCoverUrl } from '../storage/imageStore';

export interface BggSearchCandidate {
  bggId: number;
  title: string;
  yearPublished: number | null;
  thumbnailUrl: string | null;
}

export interface BggGameDetails {
  bggId: number;
  title: string;
  yearPublished: number | null;
  minPlayers: number | null;
  maxPlayers: number | null;
  playtimeMinutes: number | null;
  boxMinAge: number | null;
  complexity: number | null;
  bggRating: number | null;
  bggRank: number | null;
  description: string;
  designers: string[];
  publishers: string[];
  mechanics: string[];
  thumbnailUrl: string | null;
  imageUrl: string | null;
}

const BGG_CACHE_KEY = 'emmetts_bgg_cache_v1';
let lastBggRequestMs = 0;

async function throttleBgg(): Promise<void> {
  const now = Date.now();
  const wait = Math.max(0, 1200 - (now - lastBggRequestMs));
  if (wait > 0) {
    await new Promise((r) => setTimeout(r, wait));
  }
  lastBggRequestMs = Date.now();
}

function readBggCache(): Record<string, BggGameDetails> {
  try {
    return JSON.parse(localStorage.getItem(BGG_CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeBggCache(bggId: number, data: BggGameDetails): void {
  try {
    const cache = readBggCache();
    cache[String(bggId)] = data;
    localStorage.setItem(BGG_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Non-fatal cache write error
  }
}

/** Fetches a remote URL via the local Vite proxy first, handling HTTP 202 retries for BGG. */
async function fetchWithProxyAndRetry(targetUrl: string, maxRetries = 3): Promise<string> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('You appear to be offline. BGG lookups require an internet connection.');
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    await throttleBgg();
    const proxiedUrl = `/api/proxy?url=${encodeURIComponent(targetUrl)}`;

    let resp: Response;
    try {
      resp = await fetch(proxiedUrl);
    } catch {
      resp = await fetch(targetUrl);
    }

    if (resp.status === 202 && attempt < maxRetries) {
      // BGG queues some requests and returns 202 Accepted — wait and retry
      await new Promise((r) => setTimeout(r, 1800 * (attempt + 1)));
      continue;
    }

    if (!resp.ok) {
      throw new Error(`Request returned HTTP ${resp.status}`);
    }

    return resp.text();
  }

  throw new Error('BGG request remained queued (202) after retries. Try again in a moment.');
}

function parseXmlNumber(el: Element | null, attr = 'value'): number | null {
  const raw = el?.getAttribute(attr);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function decodeXmlEntities(str: string): string {
  const doc = new DOMParser().parseFromString(str, 'text/html');
  return doc.documentElement.textContent || str;
}

/** Fetches detailed game metadata + cover URLs from BGG XML API v2 by BGG ID. */
export async function fetchBggGameById(
  bggId: number,
  options: { bypassCache?: boolean } = {}
): Promise<BggGameDetails> {
  if (!options.bypassCache) {
    const cached = readBggCache()[String(bggId)];
    if (cached) return cached;
  }

  const url = `https://boardgamegeek.com/xmlapi2/thing?id=${bggId}&stats=1`;
  const xmlText = await fetchWithProxyAndRetry(url);
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const item = doc.querySelector('item');
  if (!item) {
    throw new Error(`No BoardGameGeek entry found for ID ${bggId}.`);
  }

  const primaryName =
    item.querySelector('name[type="primary"]')?.getAttribute('value') ||
    item.querySelector('name')?.getAttribute('value') ||
    `BGG #${bggId}`;

  const rawDesc = item.querySelector('description')?.textContent || '';
  const cleanDesc = decodeXmlEntities(rawDesc)
    .replace(/\s+/g, ' ')
    .trim();
  // Take first 2 sentences for shortDescription
  const shortDesc = cleanDesc.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');

  const links = Array.from(item.querySelectorAll('link'));
  const designers = links
    .filter((l) => l.getAttribute('type') === 'boardgamedesigner')
    .map((l) => l.getAttribute('value') || '')
    .filter(Boolean);
  const publishers = links
    .filter((l) => l.getAttribute('type') === 'boardgamepublisher')
    .map((l) => l.getAttribute('value') || '')
    .filter(Boolean);
  const mechanics = links
    .filter((l) => l.getAttribute('type') === 'boardgamemechanic')
    .map((l) => l.getAttribute('value') || '')
    .filter(Boolean)
    .slice(0, 6);

  const avgWeight = parseXmlNumber(item.querySelector('statistics ratings averageweight'));
  const avgRating = parseXmlNumber(item.querySelector('statistics ratings average'));
  const rankEl = item.querySelector('statistics ratings ranks rank[name="boardgame"]');
  const rankVal = parseXmlNumber(rankEl);

  const details: BggGameDetails = {
    bggId,
    title: primaryName,
    yearPublished: parseXmlNumber(item.querySelector('yearpublished')),
    minPlayers: parseXmlNumber(item.querySelector('minplayers')),
    maxPlayers: parseXmlNumber(item.querySelector('maxplayers')),
    playtimeMinutes: parseXmlNumber(item.querySelector('playingtime')),
    boxMinAge: parseXmlNumber(item.querySelector('minage')),
    complexity: avgWeight && avgWeight >= 1 ? Number(avgWeight.toFixed(2)) : null,
    bggRating: avgRating && avgRating > 0 ? Number(avgRating.toFixed(2)) : null,
    bggRank: rankVal && rankVal >= 1 ? Math.trunc(rankVal) : null,
    description: shortDesc,
    designers,
    publishers,
    mechanics,
    thumbnailUrl: item.querySelector('thumbnail')?.textContent?.trim() || null,
    imageUrl: item.querySelector('image')?.textContent?.trim() || null,
  };

  writeBggCache(bggId, details);
  return details;
}

/**
 * Searches BoardGameGeek by title (and optional year bias) and returns up to 6
 * candidates WITH thumbnails so the user can explicitly choose the right match.
 */
export async function searchBggByTitle(
  title: string,
  yearPublished?: number | null
): Promise<BggSearchCandidate[]> {
  const q = title.trim();
  if (!q) return [];

  const searchUrl = `https://boardgamegeek.com/xmlapi2/search?query=${encodeURIComponent(q)}&type=boardgame`;
  const xmlText = await fetchWithProxyAndRetry(searchUrl);
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const rawItems = Array.from(doc.querySelectorAll('item')).map((el) => ({
    bggId: Number(el.getAttribute('id')),
    title: el.querySelector('name')?.getAttribute('value') || 'Untitled',
    yearPublished: parseXmlNumber(el.querySelector('yearpublished')),
    thumbnailUrl: null as string | null,
  }));

  // Rank exact title + matching year highest
  const lower = q.toLowerCase();
  rawItems.sort((a, b) => {
    const aExact = a.title.toLowerCase() === lower ? 2 : a.title.toLowerCase().startsWith(lower) ? 1 : 0;
    const bExact = b.title.toLowerCase() === lower ? 2 : b.title.toLowerCase().startsWith(lower) ? 1 : 0;
    const aYear = yearPublished && a.yearPublished === yearPublished ? 2 : 0;
    const bYear = yearPublished && b.yearPublished === yearPublished ? 2 : 0;
    return bExact + bYear - (aExact + aYear);
  });

  const top = rawItems.slice(0, 6);
  if (top.length === 0) return [];

  // Batch-fetch thumbnails for the top 6 IDs in one single BGG thing request
  try {
    const idsParam = top.map((x) => x.bggId).join(',');
    const batchXml = await fetchWithProxyAndRetry(
      `https://boardgamegeek.com/xmlapi2/thing?id=${idsParam}`
    );
    const batchDoc = new DOMParser().parseFromString(batchXml, 'text/xml');
    const thumbMap = new Map<number, string>();
    for (const item of Array.from(batchDoc.querySelectorAll('item'))) {
      const id = Number(item.getAttribute('id'));
      const thumb = item.querySelector('thumbnail')?.textContent?.trim();
      if (id && thumb) thumbMap.set(id, thumb);
    }
    for (const cand of top) {
      cand.thumbnailUrl = thumbMap.get(cand.bggId) ?? null;
    }
  } catch {
    // Return candidates without thumbnails rather than failing search
  }

  return top;
}

/** Extracts an `og:image` or `twitter:image` URL from a publisher product page via local proxy. */
export async function extractImageFromPublisherPage(publisherUrl: string): Promise<string | null> {
  if (!publisherUrl || !/^https?:\/\//i.test(publisherUrl)) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const html = await fetchWithProxyAndRetry(publisherUrl, 0);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const meta =
    doc.querySelector('meta[property="og:image"]')?.getAttribute('content') ||
    doc.querySelector('meta[name="twitter:image"]')?.getAttribute('content');

  if (!meta) return null;
  try {
    return new URL(meta, publisherUrl).toString();
  } catch {
    return null;
  }
}

/**
 * Automated cover fetch for a single game following the strict priority order:
 *   - Never overwrites an uploaded image unless `force` is true.
 *   - Uses BGG ID if present -> else checks publisherUrl -> returns result metadata.
 */
export async function fetchCoverForGame(game: {
  id: string;
  bggId: number | null;
  publisherUrl: string;
  cover: { source: string };
}, options: { force?: boolean } = {}): Promise<{
  ok: boolean;
  source?: 'bgg' | 'publisher';
  sourceUrl?: string;
  thumbDataUrl?: string;
  fetchedAt?: string;
  reason?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, reason: 'Offline — connect to the internet to fetch covers.' };
  }

  if (game.cover.source === 'upload' && !options.force) {
    return { ok: false, reason: 'Skipped: custom uploaded cover takes priority.' };
  }

  // 1. BGG ID lookup
  if (game.bggId) {
    try {
      const details = await fetchBggGameById(game.bggId);
      const bestUrl = details.imageUrl || details.thumbnailUrl;
      if (bestUrl) {
        const stored = await fetchAndCacheCoverUrl(game.id, bestUrl);
        return {
          ok: true,
          source: 'bgg',
          sourceUrl: bestUrl,
          thumbDataUrl: stored.thumbDataUrl,
          fetchedAt: stored.updatedAt,
        };
      }
    } catch {
      // Fall through to publisher URL
    }
  }

  // 2. Publisher page fallback
  if (game.publisherUrl) {
    try {
      const pubImg = await extractImageFromPublisherPage(game.publisherUrl);
      if (pubImg) {
        const stored = await fetchAndCacheCoverUrl(game.id, pubImg);
        return {
          ok: true,
          source: 'publisher',
          sourceUrl: pubImg,
          thumbDataUrl: stored.thumbDataUrl,
          fetchedAt: stored.updatedAt,
        };
      }
    } catch {
      // Graceful fallback
    }
  }

  return {
    ok: false,
    reason: game.bggId
      ? 'Could not download cover from BGG or publisher page.'
      : 'No BGG ID set — use BGG title search on the game form to pick a match.',
  };
}
