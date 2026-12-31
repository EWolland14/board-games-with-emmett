/**
 * Seed Script for Firestore (`emmettboardgames-db`)
 * -------------------------------------------------
 * Seeds only the Owner profile (`emmett`) and Emmett's 13 real board games —
 * zero fake member profiles so visitors can register their own accounts.
 *
 * Usage:
 *   GOOGLE_APPLICATION_CREDENTIALS=.secrets/service-account.json \
 *   FIREBASE_PROJECT_ID=your-project-id \
 *   node scripts/seed-firestore.mjs
 */

const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'emmettboardgames-db';
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID;
const NOW = new Date().toISOString();

const OWNER_USER = {
  id: 'user-emmett',
  username: 'emmett',
  displayName: 'Emmett',
  avatarUrl: null,
  avatarColor: '#2D5A43',
  bio: 'Owner of Emmett’s Board Game Shelf.',
  favoriteGameIds: ['game-dune-uprising', 'game-war-of-the-ring', 'game-sky-team'],
  location: '',
  isPrivate: false,
  role: 'owner',
  emailVerified: true,
  acceptedGuidelinesAt: NOW,
  banned: false,
  createdAt: NOW,
  updatedAt: NOW,
};

const EMMETT_GAMES = [
  { id: 'game-dune-uprising', title: 'Dune: Imperium – Uprising', yearPublished: 2023, minPlayers: 1, maxPlayers: 6, playtimeMinutes: 120, complexity: 3.49, bggId: 397598, status: 'owned' },
  { id: 'game-mysterium', title: 'Mysterium', yearPublished: 2015, minPlayers: 2, maxPlayers: 7, playtimeMinutes: 45, complexity: 1.91, isCooperative: true, bggId: 181304, status: 'owned' },
  { id: 'game-everdell', title: 'Everdell', yearPublished: 2018, minPlayers: 1, maxPlayers: 4, playtimeMinutes: 60, complexity: 2.82, bggId: 199792, status: 'owned' },
  { id: 'game-splendor', title: 'Splendor', yearPublished: 2014, minPlayers: 2, maxPlayers: 4, playtimeMinutes: 30, complexity: 1.79, bggId: 148228, status: 'owned' },
  { id: 'game-7-wonders-architects', title: '7 Wonders: Architects', yearPublished: 2021, minPlayers: 2, maxPlayers: 7, playtimeMinutes: 25, complexity: 1.35, bggId: 346703, status: 'owned' },
  { id: 'game-furnace', title: 'Furnace', yearPublished: 2020, minPlayers: 2, maxPlayers: 4, playtimeMinutes: 45, complexity: 2.27, bggId: 318084, status: 'owned' },
  { id: 'game-catan', title: 'Catan', yearPublished: 1995, minPlayers: 3, maxPlayers: 4, playtimeMinutes: 75, complexity: 2.31, bggId: 13, status: 'owned' },
  { id: 'game-treasure-island', title: 'Treasure Island', yearPublished: 2018, minPlayers: 2, maxPlayers: 5, playtimeMinutes: 45, complexity: 2.24, bggId: 242639, status: 'owned' },
  { id: 'game-betrayal-3rd', title: 'Betrayal at House on the Hill (3rd Edition)', yearPublished: 2022, minPlayers: 3, maxPlayers: 6, playtimeMinutes: 60, complexity: 2.41, bggId: 358504, status: 'owned' },
  { id: 'game-sky-team', title: 'Sky Team', yearPublished: 2023, minPlayers: 2, maxPlayers: 2, playtimeMinutes: 15, complexity: 2.04, isCooperative: true, bggId: 373106, status: 'owned' },
  { id: 'game-azul', title: 'Azul', yearPublished: 2017, minPlayers: 2, maxPlayers: 4, playtimeMinutes: 35, complexity: 1.76, bggId: 230802, status: 'owned' },
  { id: 'game-gloomhaven-jotl', title: 'Gloomhaven: Jaws of the Lion', yearPublished: 2020, minPlayers: 1, maxPlayers: 4, playtimeMinutes: 90, complexity: 3.63, isCooperative: true, bggId: 291457, status: 'owned' },
  { id: 'game-war-of-the-ring', title: 'Lord of the Rings: War of the Ring', yearPublished: 2012, minPlayers: 2, maxPlayers: 4, playtimeMinutes: 180, complexity: 4.21, bggId: 115746, status: 'owned' },
];

async function run() {
  if (!PROJECT_ID) {
    console.log('Dry-run preview (set FIREBASE_PROJECT_ID & GOOGLE_APPLICATION_CREDENTIALS to write):');
    console.log({ databaseId: DATABASE_ID, owner: OWNER_USER.username, games: EMMETT_GAMES.length });
    return;
  }

  const { initializeApp, applicationDefault } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');

  const app = initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
  const db = getFirestore(app, DATABASE_ID);
  const batch = db.batch();

  batch.set(db.collection('users').doc(OWNER_USER.id), OWNER_USER, { merge: true });
  batch.set(db.collection('usernames').doc(OWNER_USER.username), { uid: OWNER_USER.id });

  for (const g of EMMETT_GAMES) {
    batch.set(db.collection('games').doc(g.id), { ...g, createdAt: NOW, updatedAt: NOW }, { merge: true });
  }

  await batch.commit();
  console.log(`Seeded ${EMMETT_GAMES.length} games + owner profile into "${DATABASE_ID}".`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
