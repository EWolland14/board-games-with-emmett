/**
 * Seed Script for Firestore (`emmettboardgames-db`)
 * -------------------------------------------------
 * Creates:
 *   - Owner profile + 3 test member profiles (`users` + `usernames`)
 *   - 10 board games (`games`)
 *   - Sample community ratings (`ratings`, using unique `${userId}_${gameId}` IDs)
 *   - Sample game thread & global lounge chat messages (`comments`)
 *   - Default lounge rules (`settings/lounge`)
 *
 * Usage (requires `firebase-admin` installed and GOOGLE_APPLICATION_CREDENTIALS set):
 *   GOOGLE_APPLICATION_CREDENTIALS=.secrets/service-account.json \
 *   FIREBASE_PROJECT_ID=your-project-id \
 *   node scripts/seed-firestore.mjs
 */

const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'emmettboardgames-db';
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID;

const NOW = new Date().toISOString();

const SEED_USERS = [
  {
    id: 'user-emmett',
    username: 'emmett',
    displayName: 'Emmett Wolland',
    avatarUrl: null,
    avatarColor: '#2D5A43',
    bio: 'Shelf owner & board game host.',
    favoriteGameIds: ['game-spirit-island', 'game-brass-birmingham', 'game-dune-imperium'],
    location: 'Boston, MA',
    isPrivate: false,
    role: 'owner',
    emailVerified: true,
    acceptedGuidelinesAt: NOW,
    banned: false,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'user-maya',
    username: 'maya_meadows',
    displayName: 'Maya Chen',
    avatarUrl: null,
    avatarColor: '#B85D3B',
    bio: 'Engine builders and nature themes.',
    favoriteGameIds: ['game-wingspan', 'game-cascadia'],
    location: 'Cambridge, MA',
    isPrivate: false,
    role: 'member',
    emailVerified: true,
    acceptedGuidelinesAt: NOW,
    banned: false,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'user-liam',
    username: 'liam_ironclays',
    displayName: 'Liam Patel',
    avatarUrl: null,
    avatarColor: '#3E5C76',
    bio: 'Heavy Euros and deck-building.',
    favoriteGameIds: ['game-brass-birmingham', 'game-dune-imperium'],
    location: 'Somerville, MA',
    isPrivate: false,
    role: 'member',
    emailVerified: true,
    acceptedGuidelinesAt: NOW,
    banned: false,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: 'user-chloe',
    username: 'chloe_tricks',
    displayName: 'Chloe Alvarez',
    avatarUrl: null,
    avatarColor: '#8C5E8A',
    bio: 'Trick-taking & party games.',
    favoriteGameIds: ['game-the-crew-deep-sea', 'game-codenames'],
    location: 'Brookline, MA',
    isPrivate: false,
    role: 'member',
    emailVerified: true,
    acceptedGuidelinesAt: NOW,
    banned: false,
    createdAt: NOW,
    updatedAt: NOW,
  },
];

const SEED_GAMES = [
  { id: 'game-wingspan', title: 'Wingspan', yearPublished: 2019, minPlayers: 1, maxPlayers: 5, playtimeMinutes: 60, myRating: 8.5, status: 'owned' },
  { id: 'game-wingspan-europe', title: 'Wingspan: European Expansion', yearPublished: 2019, minPlayers: 1, maxPlayers: 5, playtimeMinutes: 60, myRating: 8.5, status: 'owned', isExpansion: true, baseGameId: 'game-wingspan' },
  { id: 'game-cascadia', title: 'Cascadia', yearPublished: 2021, minPlayers: 1, maxPlayers: 4, playtimeMinutes: 35, myRating: 8.5, status: 'owned' },
  { id: 'game-spirit-island', title: 'Spirit Island', yearPublished: 2017, minPlayers: 1, maxPlayers: 4, playtimeMinutes: 110, myRating: 9.5, status: 'owned', isCooperative: true },
  { id: 'game-7-wonders-duel', title: '7 Wonders Duel', yearPublished: 2015, minPlayers: 2, maxPlayers: 2, playtimeMinutes: 30, myRating: 9.0, status: 'owned' },
  { id: 'game-the-crew-deep-sea', title: 'The Crew: Mission Deep Sea', yearPublished: 2021, minPlayers: 2, maxPlayers: 5, playtimeMinutes: 20, myRating: 8.5, status: 'owned', isCooperative: true },
  { id: 'game-dune-imperium', title: 'Dune: Imperium', yearPublished: 2020, minPlayers: 1, maxPlayers: 4, playtimeMinutes: 120, myRating: 9.0, status: 'owned' },
  { id: 'game-codenames', title: 'Codenames', yearPublished: 2015, minPlayers: 2, maxPlayers: 8, playtimeMinutes: 15, myRating: 8.0, status: 'owned' },
  { id: 'game-brass-birmingham', title: 'Brass: Birmingham', yearPublished: 2018, minPlayers: 2, maxPlayers: 4, playtimeMinutes: 120, myRating: 9.5, status: 'owned' },
  { id: 'game-arcs', title: 'Arcs', yearPublished: 2024, minPlayers: 2, maxPlayers: 4, playtimeMinutes: 90, myRating: null, status: 'wishlist' },
];

const SEED_RATINGS = [
  { userId: 'user-maya', gameId: 'game-wingspan', score: 9.5, shortReview: 'All-time comfort classic!', recommendedPlayers: 'Best at 3', playedBefore: true },
  { userId: 'user-liam', gameId: 'game-dune-imperium', score: 9.5, shortReview: 'Peak deck-builder + worker placement hybrid.', recommendedPlayers: 'Best at 4', playedBefore: true },
  { userId: 'user-chloe', gameId: 'game-the-crew-deep-sea', score: 9.5, shortReview: 'Best $15 box ever made.', recommendedPlayers: 'Best at 4', playedBefore: true },
];

const SEED_COMMENTS = [
  { id: 'msg-lounge-1', gameId: null, threadId: 'global-lounge', userId: 'user-emmett', body: 'Welcome to **Emmett’s Game Night Lounge**!', parentId: null, deleted: false },
  { id: 'msg-lounge-2', gameId: null, threadId: 'global-lounge', userId: 'user-liam', body: 'Voting for **Brass: Birmingham** this Saturday @emmett!', parentId: 'msg-lounge-1', deleted: false },
  { id: 'msg-wingspan-1', gameId: 'game-wingspan', threadId: 'game:game-wingspan', userId: 'user-maya', body: 'European Expansion teal powers are a must-play.', parentId: null, deleted: false },
];

async function run() {
  if (!PROJECT_ID) {
    console.log('Dry-run preview (set FIREBASE_PROJECT_ID & GOOGLE_APPLICATION_CREDENTIALS to write):');
    console.log({
      databaseId: DATABASE_ID,
      users: SEED_USERS.length,
      games: SEED_GAMES.length,
      ratings: SEED_RATINGS.length,
      comments: SEED_COMMENTS.length,
    });
    return;
  }

  const { initializeApp, applicationDefault } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');

  const app = initializeApp({
    credential: applicationDefault(),
    projectId: PROJECT_ID,
  });

  const db = getFirestore(app, DATABASE_ID);
  const batch = db.batch();

  for (const u of SEED_USERS) {
    batch.set(db.collection('users').doc(u.id), u, { merge: true });
    batch.set(db.collection('usernames').doc(u.username.toLowerCase()), { uid: u.id });
  }
  for (const g of SEED_GAMES) {
    batch.set(db.collection('games').doc(g.id), { ...g, createdAt: NOW, updatedAt: NOW }, { merge: true });
  }
  for (const r of SEED_RATINGS) {
    const id = `${r.userId}_${r.gameId}`;
    batch.set(db.collection('ratings').doc(id), { id, ...r, createdAt: NOW, updatedAt: NOW }, { merge: true });
  }
  for (const c of SEED_COMMENTS) {
    batch.set(db.collection('comments').doc(c.id), { ...c, createdAt: NOW, editedAt: null }, { merge: true });
  }
  batch.set(
    db.collection('settings').doc('lounge'),
    {
      loungeRules: '1. Be kind.\n2. No campaign spoilers.\n3. Never share private personal info.',
      updatedAt: NOW,
    },
    { merge: true }
  );

  await batch.commit();
  console.log(`Seeded Firestore database "${DATABASE_ID}" in project "${PROJECT_ID}".`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
