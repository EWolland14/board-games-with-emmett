/**
 * Text Safety, Markdown Formatting, YouTube Parsing & Spam Protection
 * -------------------------------------------------------------------
 * - Escapes HTML to prevent XSS in chat messages and reviews
 * - Parses YouTube links into clean inline embed metadata
 * - Flags potential profanity or suspicious links for owner review (never silently blocks)
 * - Rate-limits writes per user (default: 10 comments per rolling 60s window)
 */

/** Extracts a 11-character YouTube video ID from common YouTube URL formats. */
export function extractYouTubeId(url: string): string | null {
  try {
    const trimmed = url.trim();
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live')
      ) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getYouTubeThumbnail(videoId: string): string {
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

export function getYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}

/** Finds all unique YouTube video IDs referenced inside a text message. */
export function extractYouTubeIdsFromText(text: string): string[] {
  const urlMatches = text.match(/https?:\/\/[^\s<>"')]+/gi) ?? [];
  const ids = new Set<string>();
  for (const url of urlMatches) {
    const id = extractYouTubeId(url);
    if (id) ids.add(id);
  }
  return Array.from(ids);
}

/** Escapes HTML special characters so raw markup can never execute. */
export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders safe inline markdown tokens (bold, italic, links, @mentions)
 * into an escaped HTML string safe for display.
 */
export function renderSafeMarkdownHtml(raw: string): string {
  let safe = escapeHtml(raw);

  // Markdown links: [label](https://...)
  safe = safe.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer nofollow">$1</a>'
  );

  // Auto-link bare URLs not already inside an href="..."
  safe = safe.replace(
    /(^|[\s(])(https?:\/\/[^\s<>"')]+)/g,
    '$1<a href="$2" target="_blank" rel="noopener noreferrer nofollow">$2</a>'
  );

  // Bold **text**
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // Italic *text*
  safe = safe.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');

  // @username mentions
  safe = safe.replace(
    /(^|[\s(])@([a-zA-Z0-9_]{3,20})\b/g,
    '$1<span class="mention-chip">@$2</span>'
  );

  // Preserve newlines
  safe = safe.replace(/\n/g, '<br />');
  return safe;
}

/** Extracts unique @mentioned usernames (lowercased) from message text. */
export function extractMentions(text: string): string[] {
  const matches = text.matchAll(/(?:^|[\s(])@([a-zA-Z0-9_]{3,20})\b/g);
  const set = new Set<string>();
  for (const m of matches) {
    set.add(m[1].toLowerCase());
  }
  return Array.from(set);
}

/** Basic profanity / spam-link detector that flags messages for review instead of silently blocking. */
const FLAGGED_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'slur',
  'idiot',
  'scam',
  'crypto giveaway',
  'free money',
];

export function detectFlaggedContent(text: string): string | null {
  const lower = text.toLowerCase();
  for (const word of FLAGGED_WORDS) {
    const regex = new RegExp(`\\b${word.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(lower)) {
      return `Auto-flagged: matched moderation keyword ("${word}")`;
    }
  }

  // Flag messages containing 3+ links or known URL shorteners for quick review
  const urls = text.match(/https?:\/\/[^\s]+/gi) ?? [];
  if (urls.length >= 3) {
    return 'Auto-flagged: multiple external links in one message';
  }
  if (urls.some((u) => /bit\.ly|tinyurl\.com|t\.co/i.test(u))) {
    return 'Auto-flagged: shortened URL detected';
  }
  return null;
}

/** Simple in-memory sliding-window write rate limiter (10 writes per 60 seconds per user). */
const writeTimestampsByUser = new Map<string, number[]>();

export function checkWriteRateLimit(
  userId: string,
  maxPerMinute = 10
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - 60_000;
  const recent = (writeTimestampsByUser.get(userId) ?? []).filter((t) => t > cutoff);

  if (recent.length >= maxPerMinute) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000));
    writeTimestampsByUser.set(userId, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  writeTimestampsByUser.set(userId, recent);
  return { allowed: true, retryAfterSec: 0 };
}

/** Validates usernames: 3–20 characters, letters/numbers/underscores only. */
export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 20) {
    return 'Username must be between 3 and 20 characters.';
  }
  if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
    return 'Username may only contain letters, numbers, and underscores.';
  }
  return null;
}
