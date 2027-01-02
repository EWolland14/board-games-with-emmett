/**
 * Shared Lightweight Server Social Store (used by both Vite dev & Cloud Run `server.mjs`)
 * ---------------------------------------------------------------------------------------
 * Keeps public member profiles, friend requests, drag rankings, polls, Want to Play,
 * Haven't Played Yet stars, Lounge chat, and Community Play Photos synced across
 * devices immediately—even before Firebase Firestore credentials are configured!
 *
 * Security note: NEVER stores emails or passwords. Only public profile fields are saved.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.social-data');
const DATA_FILE = path.join(DATA_DIR, 'social-state.json');

const EMPTY_STATE = {
  users: [],
  friendships: [],
  rankings: [],
  polls: [],
  wantToPlay: [],
  unplayedMarks: [],
  comments: [],
  communityPlayPhotos: [],
};

let memoryState = null;
let writeChain = Promise.resolve();

function sanitizeUser(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.username) return null;
  const isDefaultOwner = raw.id === 'user-emmett';
  return {
    id: String(raw.id),
    username: String(raw.username).slice(0, 20),
    displayName: String(raw.displayName || raw.username).slice(0, 60),
    avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl : null,
    avatarColor: typeof raw.avatarColor === 'string' ? raw.avatarColor : '#2D5A43',
    bio: String(raw.bio || '').slice(0, 280),
    favoriteGameIds: Array.isArray(raw.favoriteGameIds) ? raw.favoriteGameIds.slice(0, 5) : [],
    location: String(raw.location || '').slice(0, 80),
    isPrivate: Boolean(raw.isPrivate),
    role: isDefaultOwner ? 'owner' : 'member',
    emailVerified: Boolean(raw.emailVerified ?? true),
    acceptedGuidelinesAt: raw.acceptedGuidelinesAt ?? null,
    banned: Boolean(raw.banned),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

async function loadState() {
  if (memoryState) return memoryState;
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    memoryState = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      friendships: Array.isArray(parsed.friendships) ? parsed.friendships : [],
      rankings: Array.isArray(parsed.rankings) ? parsed.rankings : [],
      polls: Array.isArray(parsed.polls) ? parsed.polls : [],
      wantToPlay: Array.isArray(parsed.wantToPlay) ? parsed.wantToPlay : [],
      unplayedMarks: Array.isArray(parsed.unplayedMarks) ? parsed.unplayedMarks : [],
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      communityPlayPhotos: Array.isArray(parsed.communityPlayPhotos)
        ? parsed.communityPlayPhotos
        : [],
    };
  } catch {
    memoryState = structuredClone(EMPTY_STATE);
  }
  return memoryState;
}

function persistState(state) {
  writeChain = writeChain
    .then(async () => {
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
    })
    .catch(() => {
      // Non-fatal if container filesystem is read-only; memoryState still serves requests
    });
  return writeChain;
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.end(JSON.stringify(payload));
}

function upsertByKey(list, item, key = 'id', prepend = false) {
  const idx = list.findIndex((x) => x[key] === item[key]);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...item };
  } else if (prepend) {
    list.unshift(item);
  } else {
    list.push(item);
  }
}

/**
 * Handles `/api/social` and `/api/social/*` requests.
 * `subPath` is the pathname portion AFTER `/api/social` (e.g. `""`, `"/user"`, `"/friendship/abc"`).
 */
export async function handleSocialApi(req, res, subPath) {
  try {
    const state = await loadState();
    const cleanPath = (subPath || '').replace(/\/+$/, '');
    const parts = cleanPath.split('/').filter(Boolean);
    const resource = parts[0] || '';
    const itemId = parts[1] ? decodeURIComponent(parts[1]) : '';

    if (req.method === 'GET' && !resource) {
      sendJson(res, 200, state);
      return true;
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);

      if (resource === 'user') {
        const clean = sanitizeUser(body);
        if (!clean) {
          sendJson(res, 400, { error: 'Valid user profile required.' });
          return true;
        }
        upsertByKey(state.users, clean, 'id', false);
        await persistState(state);
        sendJson(res, 200, { ok: true, user: clean });
        return true;
      }

      if (resource === 'friendship') {
        if (!body?.id || !body?.requesterId || !body?.recipientId) {
          sendJson(res, 400, { error: 'Invalid friendship payload.' });
          return true;
        }
        upsertByKey(state.friendships, body, 'id', true);
        await persistState(state);
        sendJson(res, 200, { ok: true, friendship: body });
        return true;
      }

      if (resource === 'ranking') {
        if (!body?.userId || !Array.isArray(body?.rankedGameIds)) {
          sendJson(res, 400, { error: 'Invalid ranking payload.' });
          return true;
        }
        upsertByKey(state.rankings, body, 'userId', false);
        await persistState(state);
        sendJson(res, 200, { ok: true, ranking: body });
        return true;
      }

      if (resource === 'poll') {
        if (!body?.id || !body?.title) {
          sendJson(res, 400, { error: 'Invalid poll payload.' });
          return true;
        }
        upsertByKey(state.polls, body, 'id', true);
        await persistState(state);
        sendJson(res, 200, { ok: true, poll: body });
        return true;
      }

      if (resource === 'want') {
        if (!body?.id || !body?.userId || !body?.gameId) {
          sendJson(res, 400, { error: 'Invalid want payload.' });
          return true;
        }
        upsertByKey(state.wantToPlay, body, 'id', true);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }

      if (resource === 'unplayed') {
        if (!body?.id || !body?.userId || !body?.gameId) {
          sendJson(res, 400, { error: 'Invalid unplayed mark payload.' });
          return true;
        }
        upsertByKey(state.unplayedMarks, body, 'id', true);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }

      if (resource === 'comment') {
        if (!body?.id || !body?.threadId) {
          sendJson(res, 400, { error: 'Invalid comment payload.' });
          return true;
        }
        upsertByKey(state.comments, body, 'id', false);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }

      if (resource === 'table-photo') {
        if (!body?.id || !body?.gameId) {
          sendJson(res, 400, { error: 'Invalid table photo payload.' });
          return true;
        }
        upsertByKey(state.communityPlayPhotos, body, 'id', true);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }
    }

    if (req.method === 'DELETE' && itemId) {
      if (resource === 'user') {
        state.users = state.users.filter((u) => u.id !== itemId);
        state.friendships = state.friendships.filter(
          (f) => f.requesterId !== itemId && f.recipientId !== itemId
        );
        state.rankings = state.rankings.filter((r) => r.userId !== itemId);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }
      if (resource === 'friendship') {
        state.friendships = state.friendships.filter((f) => f.id !== itemId);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }
      if (resource === 'poll') {
        state.polls = state.polls.filter((p) => p.id !== itemId);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }
      if (resource === 'want') {
        state.wantToPlay = state.wantToPlay.filter((w) => w.id !== itemId);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }
      if (resource === 'unplayed') {
        state.unplayedMarks = state.unplayedMarks.filter((m) => m.id !== itemId);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }
      if (resource === 'table-photo') {
        state.communityPlayPhotos = state.communityPlayPhotos.filter((p) => p.id !== itemId);
        await persistState(state);
        sendJson(res, 200, { ok: true });
        return true;
      }
    }

    sendJson(res, 404, { error: 'Unknown social endpoint.' });
    return true;
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Social API error',
    });
    return true;
  }
}
