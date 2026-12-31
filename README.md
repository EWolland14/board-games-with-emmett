# Emmett's Board Game Shelf

A personal board game collection tracker, play logger, stats dashboard, and shared community hub built with React, TypeScript, Vite, IndexedDB, and Firebase/Firestore (`emmettboardgames-db`).

## Quick Start (Local Mode — works immediately)

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. The app seeds 10 realistic games, 16 play sessions, 4 community profiles (Owner + 3 test members), community ratings, and chat messages out of the box so every view and role works right away.

## Tests & Production Build

```bash
npm test          # Runs Firestore access-rule verification tests
npm run build     # Type-checks and builds production bundle
```

## Connecting Live Firestore (`emmettboardgames-db`)

1. In the **Firebase Console**, create or open your project and enable **Authentication** (Email/Password) and **Cloud Firestore** with database ID **`emmettboardgames-db`**.
2. Copy `.env.example` to `.env.local` (gitignored) and fill in your Firebase Web App config (`VITE_FIREBASE_*`) and `VITE_OWNER_UID`.
3. Deploy the included security rules and composite indexes to `emmettboardgames-db`:
   ```bash
   npx firebase-tools login
   npx firebase-tools use <your-project-id>
   npx firebase-tools deploy --only firestore
   ```
4. *(Optional)* Seed sample data into `emmettboardgames-db`:
   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=.secrets/service-account.json \
   FIREBASE_PROJECT_ID=<your-project-id> \
   node scripts/seed-firestore.mjs
   ```
