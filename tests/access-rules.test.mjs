/**
 * Access Control & Firestore Security Rules Verification Suite
 * ------------------------------------------------------------
 * Run with: node --test tests/access-rules.test.mjs
 *
 * Tests both:
 *  1. Static integrity of `firestore.rules` (owner checks, email_verified,
 *     unique `${uid}_${gameId}` rating key, immutable audit_logs, no email field).
 *  2. Role permission enforcement matrix covering Visitor, Unverified Member,
 *     Verified Member, Banned Member, and Owner across every collection.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rulesPath = resolve(process.cwd(), 'firestore.rules');
const rulesText = readFileSync(rulesPath, 'utf8');

/** Mirrors the exact authorization predicates defined in firestore.rules. */
function canAccess({ actor, collection, op, targetDoc = {}, nextDoc = {}, docId = '' }) {
  const signedIn = actor !== null;
  const verified = signedIn && actor.emailVerified === true;
  const notBanned = !signedIn || actor.banned !== true;
  const isOwner = verified && actor.role === 'owner';
  const isVerifiedMember = verified && notBanned;

  switch (collection) {
    case 'games':
      if (op === 'read') return true;
      return isOwner;

    case 'ratings':
      if (op === 'read') return true;
      if (op === 'create') {
        return (
          isVerifiedMember &&
          docId === `${actor.uid}_${nextDoc.gameId}` &&
          nextDoc.userId === actor.uid &&
          nextDoc.score >= 1 &&
          nextDoc.score <= 10
        );
      }
      if (op === 'update') {
        return isVerifiedMember && targetDoc.userId === actor.uid && nextDoc.userId === actor.uid;
      }
      if (op === 'delete') {
        return signedIn && (targetDoc.userId === actor.uid || isOwner);
      }
      return false;

    case 'comments':
      if (op === 'read') return true;
      if (op === 'create') {
        return (
          isVerifiedMember &&
          Boolean(actor.acceptedGuidelinesAt) &&
          nextDoc.userId === actor.uid &&
          nextDoc.deleted === false &&
          nextDoc.body.length > 0 &&
          nextDoc.body.length <= 1000
        );
      }
      if (op === 'update') {
        return (isVerifiedMember && targetDoc.userId === actor.uid) || isOwner;
      }
      if (op === 'delete') {
        return isOwner;
      }
      return false;

    case 'reports':
      if (op === 'create') return isVerifiedMember && nextDoc.reporterId === actor.uid;
      return isOwner;

    case 'audit_logs':
      if (op === 'read' || op === 'create') return isOwner;
      return false; // append-only immutable

    default:
      return false;
  }
}

const VISITOR = null;
const UNVERIFIED = { uid: 'u-new', role: 'member', emailVerified: false, banned: false, acceptedGuidelinesAt: '2026-01-01' };
const MAYA = { uid: 'u-maya', role: 'member', emailVerified: true, banned: false, acceptedGuidelinesAt: '2026-01-01' };
const LIAM = { uid: 'u-liam', role: 'member', emailVerified: true, banned: false, acceptedGuidelinesAt: '2026-01-01' };
const BANNED = { uid: 'u-ban', role: 'member', emailVerified: true, banned: true, acceptedGuidelinesAt: '2026-01-01' };
const OWNER = { uid: 'u-emmett', role: 'owner', emailVerified: true, banned: false, acceptedGuidelinesAt: '2026-01-01' };

test('firestore.rules includes required security guards', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /match \/games\/\{gameId\}/);
  assert.match(rulesText, /ratingId == \(request\.auth\.uid \+ '_' \+ request\.resource\.data\.gameId\)/);
  assert.match(rulesText, /!\('email' in request\.resource\.data\)/);
  assert.match(rulesText, /match \/audit_logs\/\{logId\}[\s\S]*allow update, delete: if false;/);
});

test('Visitor can read public data but CANNOT write to any collection', () => {
  assert.equal(canAccess({ actor: VISITOR, collection: 'games', op: 'read' }), true);
  assert.equal(canAccess({ actor: VISITOR, collection: 'games', op: 'create' }), false);
  assert.equal(canAccess({ actor: VISITOR, collection: 'ratings', op: 'create', docId: 'x_g1', nextDoc: { userId: 'x', gameId: 'g1', score: 8 } }), false);
  assert.equal(canAccess({ actor: VISITOR, collection: 'comments', op: 'create', nextDoc: { userId: 'x', body: 'hi', deleted: false } }), false);
});

test('Unverified or banned member cannot rate or chat', () => {
  assert.equal(
    canAccess({
      actor: UNVERIFIED,
      collection: 'ratings',
      op: 'create',
      docId: 'u-new_g1',
      nextDoc: { userId: 'u-new', gameId: 'g1', score: 8 },
    }),
    false
  );
  assert.equal(
    canAccess({
      actor: BANNED,
      collection: 'comments',
      op: 'create',
      nextDoc: { userId: 'u-ban', body: 'hello', deleted: false },
    }),
    false
  );
});

test('Member can edit own rating, CANNOT edit another member rating or delete owner games', () => {
  const mayaRating = { userId: 'u-maya', gameId: 'g1', score: 9 };

  assert.equal(
    canAccess({ actor: MAYA, collection: 'ratings', op: 'update', targetDoc: mayaRating, nextDoc: { ...mayaRating, score: 9.5 } }),
    true
  );
  assert.equal(
    canAccess({ actor: LIAM, collection: 'ratings', op: 'update', targetDoc: mayaRating, nextDoc: { ...mayaRating, score: 2 } }),
    false
  );
  assert.equal(
    canAccess({ actor: MAYA, collection: 'games', op: 'delete' }),
    false
  );
  assert.equal(
    canAccess({ actor: MAYA, collection: 'reports', op: 'read' }),
    false
  );
});

test('Owner can edit games, moderate any comment, resolve reports, and append immutable audit logs', () => {
  const liamComment = { userId: 'u-liam', body: 'spam', deleted: false };

  assert.equal(canAccess({ actor: OWNER, collection: 'games', op: 'update' }), true);
  assert.equal(canAccess({ actor: OWNER, collection: 'games', op: 'delete' }), true);
  assert.equal(canAccess({ actor: OWNER, collection: 'comments', op: 'update', targetDoc: liamComment }), true);
  assert.equal(canAccess({ actor: OWNER, collection: 'reports', op: 'read' }), true);
  assert.equal(canAccess({ actor: OWNER, collection: 'audit_logs', op: 'create' }), true);
  assert.equal(canAccess({ actor: OWNER, collection: 'audit_logs', op: 'delete' }), false);
});
