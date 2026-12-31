# Emmett's Board Game Shelf

A personal, local-first board game collection tracker, rules organizer, play logger, and tabletop stats dashboard.

## Running Locally

```bash
npm install
npm run dev
```

Then open **http://localhost:5173** in your browser.

### Production Build & Preview
```bash
npm run build
npm run preview
```

## Storage & Offline Support
- Structured collection data (games, players, plays, presets, settings) is autosaved in `localStorage`.
- Uploaded and fetched cover images are resized into grid thumbnails + full detail variants and cached offline in `IndexedDB`.
- The Vite dev/preview server includes a lightweight `/api/proxy` middleware to avoid browser CORS blocks when downloading cover images or calling external APIs.
