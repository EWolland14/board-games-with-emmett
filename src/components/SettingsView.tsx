import { useRef, useState } from 'react';
import {
  Ban,
  Database,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  MapPin,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Sun,
  Tag,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AppSettings,
  Game,
  Player,
  ShelfDatabase,
  UserBlock,
  UserProfile,
} from '../types/models';
import {
  exportGamesToCsv,
  parseCsvText,
  triggerFileDownload,
} from '../utils/csvTools';
import { fetchCoverForGame } from '../services/bggService';
import { FIRESTORE_DATABASE_ID } from '../firebase/config';

interface SettingsViewProps {
  db: ShelfDatabase;
  currentUser: UserProfile | null;
  isOwner: boolean;
  cloudSyncStatus: { state: 'offline' | 'connecting' | 'live' | 'error'; detail?: string };
  players: Player[];
  settings: AppSettings;
  blocks: UserBlock[];
  onAddPlayer: (name: string, color: string) => void;
  onDeletePlayer: (player: Player) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onImportJson: (incoming: ShelfDatabase) => void;
  onImportCsvGames: (newGames: Game[]) => void;
  onBulkUpdateCovers: (updates: { gameId: string; cover: Game['cover']; thumbUrl: string }[]) => void;
  onUnblockUser: (blockedUserId: string) => void;
  onRequestDeleteAccount: () => void;
  onRequestResetSampleData: () => void;
}

const PLAYER_COLORS = [
  '#2D5A43',
  '#B85D3B',
  '#3E5C76',
  '#8C5E8A',
  '#C87D28',
  '#9E3B4B',
  '#2B7A78',
  '#5D6D3A',
];

const CSV_TARGET_FIELDS = [
  { key: 'title', label: 'Title *' },
  { key: 'publisher', label: 'Publisher' },
  { key: 'designers', label: 'Designer(s)' },
  { key: 'yearPublished', label: 'Year' },
  { key: 'minPlayers', label: 'Min Players' },
  { key: 'maxPlayers', label: 'Max Players' },
  { key: 'playtimeMinutes', label: 'Playtime (min)' },
  { key: 'complexity', label: 'Complexity (1–5)' },
  { key: 'myRating', label: 'My Rating (1–10)' },
  { key: 'pricePaid', label: 'Price Paid' },
  { key: 'location', label: 'Shelf Location' },
  { key: 'bggId', label: 'BGG ID' },
  { key: 'notes', label: 'Notes' },
] as const;

export function SettingsView({
  db,
  currentUser,
  isOwner,
  cloudSyncStatus,
  players,
  settings,
  blocks,
  onAddPlayer,
  onDeletePlayer,
  onUpdateSettings,
  onImportJson,
  onImportCsvGames,
  onBulkUpdateCovers,
  onUnblockUser,
  onRequestDeleteAccount,
  onRequestResetSampleData,
}: SettingsViewProps) {
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerColor, setNewPlayerColor] = useState(PLAYER_COLORS[0]);
  const [newLocation, setNewLocation] = useState('');
  const [newTag, setNewTag] = useState('');
  const [importMessage, setImportMessage] = useState<string | null>(null);

  // CSV Column Mapping state
  const [csvParsed, setCsvParsed] = useState<{ headers: string[]; rows: string[][] } | null>(null);
  const [csvMap, setCsvMap] = useState<Record<string, string>>({});

  // Bulk fetch missing covers progress state
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number; log: string[] } | null>(null);

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const handleCreatePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlayerName.trim();
    if (!trimmed) return;
    onAddPlayer(trimmed, newPlayerColor);
    setNewPlayerName('');
    setNewPlayerColor(PLAYER_COLORS[(players.length + 1) % PLAYER_COLORS.length]);
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLocation.trim();
    if (!trimmed || settings.savedLocations.includes(trimmed)) return;
    onUpdateSettings({ savedLocations: [...settings.savedLocations, trimmed] });
    setNewLocation('');
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTag.trim();
    if (!trimmed || settings.savedTags.includes(trimmed)) return;
    onUpdateSettings({ savedTags: [...settings.savedTags, trimmed] });
    setNewTag('');
  };

  const handleExportJson = () => {
    const filename = `emmetts-board-game-shelf-${new Date().toISOString().slice(0, 10)}.json`;
    triggerFileDownload(filename, JSON.stringify(db, null, 2), 'application/json');
    setImportMessage(`Exported full backup to ${filename}.`);
  };

  const handleExportCsv = () => {
    const filename = `emmetts-board-game-shelf-${new Date().toISOString().slice(0, 10)}.csv`;
    triggerFileDownload(filename, exportGamesToCsv(db.games), 'text/csv;charset=utf-8');
    setImportMessage(`Exported ${db.games.length} games to ${filename}.`);
  };

  const handleJsonFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ShelfDatabase;
      if (!parsed || !Array.isArray(parsed.games)) {
        setImportMessage('Invalid JSON backup file (missing games array).');
        return;
      }
      onImportJson(parsed);
      setImportMessage(`Restored backup with ${parsed.games.length} games.`);
    } catch {
      setImportMessage('Could not parse JSON file.');
    }
  };

  const handleCsvFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvText(text);
    if (parsed.headers.length === 0) {
      setImportMessage('CSV file appears empty.');
      return;
    }
    // Auto-guess column mapping by header name
    const guessed: Record<string, string> = {};
    for (const f of CSV_TARGET_FIELDS) {
      const match = parsed.headers.find(
        (h) =>
          h.toLowerCase().replace(/[^a-z0-9]/g, '') ===
            f.key.toLowerCase().replace(/[^a-z0-9]/g, '') ||
          h.toLowerCase().includes(f.label.replace('*', '').trim().toLowerCase().split(' ')[0])
      );
      if (match) guessed[f.key] = match;
    }
    setCsvParsed(parsed);
    setCsvMap(guessed);
    setImportMessage(`Loaded ${parsed.rows.length} CSV rows. Confirm column mapping below.`);
  };

  const runCsvImport = () => {
    if (!csvParsed) return;
    const titleCol = csvMap.title;
    if (!titleCol) {
      setImportMessage('Please map a CSV column to "Title".');
      return;
    }

    const idx = (fieldKey: string) =>
      csvMap[fieldKey] ? csvParsed.headers.indexOf(csvMap[fieldKey]) : -1;
    const cell = (row: string[], fieldKey: string) => {
      const i = idx(fieldKey);
      return i >= 0 ? (row[i] ?? '').trim() : '';
    };
    const numOrNull = (s: string) => {
      const n = Number(s.replace(/[^0-9.-]/g, ''));
      return s && Number.isFinite(n) ? n : null;
    };

    const now = new Date().toISOString();
    const imported: Game[] = [];
    for (const row of csvParsed.rows) {
      const title = cell(row, 'title');
      if (!title) continue;
      const minP = Math.max(1, Math.trunc(numOrNull(cell(row, 'minPlayers')) ?? 2));
      const maxP = Math.max(minP, Math.trunc(numOrNull(cell(row, 'maxPlayers')) ?? Math.max(4, minP)));
      imported.push({
        id: `game-csv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        publisher: cell(row, 'publisher'),
        designers: cell(row, 'designers')
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean),
        yearPublished: numOrNull(cell(row, 'yearPublished')),
        shortDescription: '',
        notes: cell(row, 'notes'),
        isExpansion: false,
        baseGameId: null,
        minPlayers: minP,
        maxPlayers: maxP,
        bestPlayerCounts: [],
        boxMinAge: 10,
        recommendedAge: null,
        playtimeMinutes: Math.max(1, Math.trunc(numOrNull(cell(row, 'playtimeMinutes')) ?? 45)),
        playtimeScalesWithPlayers: true,
        playtimeNotes: '',
        complexity: numOrNull(cell(row, 'complexity')),
        isCooperative: false,
        mechanics: [],
        themes: [],
        customTags: ['CSV Import'],
        status: 'owned',
        purchaseDate: null,
        pricePaid: numOrNull(cell(row, 'pricePaid')),
        whereBought: '',
        isGift: false,
        condition: 'Good',
        missingPieces: false,
        missingPiecesNotes: '',
        location: cell(row, 'location'),
        myRating: numOrNull(cell(row, 'myRating')),
        shortReview: '',
        playerRatings: {},
        bggId: numOrNull(cell(row, 'bggId')),
        bggRating: null,
        bggRank: null,
        publisherUrl: '',
        cover: {
          source: 'placeholder',
          sourceUrl: null,
          fetchedAt: null,
          hasLocalImage: false,
        },
        rulesLinks: [],
        teachInFiveMinutes: '',
        quickReference: {
          setupSteps: '',
          turnStructure: '',
          scoring: '',
          commonRuleQuestions: '',
        },
        customSummary: '',
        createdAt: now,
        updatedAt: now,
      });
    }

    onImportCsvGames(imported);
    setCsvParsed(null);
    setImportMessage(`Imported ${imported.length} games from CSV.`);
  };

  const handleBulkFetchMissingCovers = async () => {
    const missing = db.games.filter(
      (g) => g.cover.source === 'placeholder' || !g.cover.hasLocalImage
    );
    if (missing.length === 0) {
      setBulkProgress({ done: 0, total: 0, log: ['All games already have local cached covers!'] });
      return;
    }

    setBulkBusy(true);
    const logs: string[] = [];
    const updates: { gameId: string; cover: Game['cover']; thumbUrl: string }[] = [];
    setBulkProgress({ done: 0, total: missing.length, log: ['Starting cover fetch…'] });

    for (let i = 0; i < missing.length; i++) {
      const g = missing[i];
      const res = await fetchCoverForGame(g, { force: false });
      if (res.ok && res.source && res.thumbDataUrl) {
        updates.push({
          gameId: g.id,
          cover: {
            ...g.cover,
            source: res.source,
            sourceUrl: res.sourceUrl ?? null,
            fetchedAt: res.fetchedAt ?? new Date().toISOString(),
            hasLocalImage: true,
          },
          thumbUrl: res.thumbDataUrl,
        });
        logs.push(`✓ ${g.title} — fetched from ${res.source.toUpperCase()}`);
      } else {
        logs.push(`– ${g.title} — skipped (${res.reason ?? 'no image found'})`);
      }
      setBulkProgress({ done: i + 1, total: missing.length, log: [...logs] });
    }

    if (updates.length > 0) {
      onBulkUpdateCovers(updates);
    }
    setBulkBusy(false);
  };

  const myBlocks = currentUser
    ? blocks.filter((b) => b.blockerId === currentUser.id)
    : [];

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings, Backup & Import</h1>
          <p className="page-subtitle">
            Manage players, shelf locations, tags, CSV/JSON/BGG tools, cover cache, and privacy.
          </p>
        </div>
      </header>

      <div className="detail-grid">
        {/* LEFT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* JSON & CSV IMPORT / EXPORT */}
          <section className="panel">
            <h2 className="panel-title">
              <FileSpreadsheet size={17} color="var(--accent-primary)" />
              Import & Export (JSON & CSV)
            </h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleExportJson}>
                <Download size={14} /> Export JSON Backup
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
                <Download size={14} /> Export CSV
              </button>
              {isOwner && (
                <>
                  <input
                    ref={jsonInputRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={(e) => handleJsonFile(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => jsonInputRef.current?.click()}
                  >
                    <Upload size={14} /> Import JSON
                  </button>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    style={{ display: 'none' }}
                    onChange={(e) => handleCsvFile(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => csvInputRef.current?.click()}
                  >
                    <Upload size={14} /> Import CSV (with Column Map)
                  </button>
                </>
              )}
            </div>

            {importMessage && (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
                {importMessage}
              </div>
            )}

            {/* CSV COLUMN MAPPING STEP */}
            {csvParsed && (
              <div
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 10 }}>
                  Map CSV Columns ({csvParsed.rows.length} rows detected)
                </div>
                <div className="form-grid">
                  {CSV_TARGET_FIELDS.map((f) => (
                    <div key={f.key} className="field">
                      <label className="field-label">{f.label}</label>
                      <select
                        className="select"
                        value={csvMap[f.key] ?? ''}
                        onChange={(e) =>
                          setCsvMap((prev) => ({ ...prev, [f.key]: e.target.value }))
                        }
                      >
                        <option value="">— Skip —</option>
                        {csvParsed.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setCsvParsed(null)}
                  >
                    Cancel
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={runCsvImport}>
                    Import {csvParsed.rows.length} Rows
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* BULK COVER IMAGE FETCHER (OWNER ONLY) */}
          {isOwner && (
          <section className="panel">
            <h2 className="panel-title">
              <ImageIcon size={17} color="var(--accent-primary)" />
              Cover Image Cache (Offline IndexedDB)
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Automatically fetches missing covers from BGG (by ID) or publisher URLs with
              polite rate-limiting, skips failures without blocking, and saves compressed
              offline copies into IndexedDB. Uploaded images are never overwritten.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={bulkBusy}
              onClick={handleBulkFetchMissingCovers}
            >
              <RefreshCw size={14} />
              {bulkBusy ? 'Fetching Missing Covers…' : 'Fetch Missing Covers'}
            </button>
            {bulkProgress && (
              <div style={{ marginTop: 12 }}>
                <div className="font-mono" style={{ fontSize: 12, marginBottom: 6 }}>
                  Progress: {bulkProgress.done} / {bulkProgress.total}
                </div>
                <div
                  style={{
                    maxHeight: 140,
                    overflowY: 'auto',
                    padding: 10,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-inset)',
                    fontSize: 12,
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {bulkProgress.log.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              </div>
            )}
          </section>
          )}

          {/* SAVED PLAYERS */}
          <section className="panel">
            <h2 className="panel-title">
              <Users size={17} color="var(--accent-primary)" />
              Saved Table Players ({players.length})
            </h2>
            <form
              onSubmit={handleCreatePlayer}
              style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}
            >
              <input
                className="input"
                style={{ flex: 1, minWidth: 160 }}
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                placeholder="Add player name…"
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {PLAYER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewPlayerColor(c)}
                    aria-label={`Color ${c}`}
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      background: c,
                      border:
                        newPlayerColor === c
                          ? '2px solid var(--text-primary)'
                          : '2px solid transparent',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={14} /> Add
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {players.map((p) => (
                <div key={p.id} className="resource-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: '50%',
                        background: p.color,
                      }}
                    />
                    <strong>{p.name}</strong>
                    {p.isSelf && <span className="tag-pill accent">You</span>}
                  </div>
                  {!p.isSelf && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => onDeletePlayer(p)}
                      aria-label={`Remove ${p.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* APPEARANCE */}
          <section className="panel">
            <h2 className="panel-title">Appearance</h2>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 600 }}>Color Theme</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  Warm Linen (Light) or Deep Walnut (Dark)
                </div>
              </div>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn${settings.theme === 'light' ? ' active' : ''}`}
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                >
                  <Sun size={14} /> Light
                </button>
                <button
                  type="button"
                  className={`segmented-btn${settings.theme === 'dark' ? ' active' : ''}`}
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                >
                  <Moon size={14} /> Dark
                </button>
              </div>
            </div>
          </section>

          {/* FIRESTORE LIVE MULTI-DEVICE SYNC STATUS */}
          <section className="panel">
            <h2 className="panel-title">
              <Database size={17} color="var(--accent-primary)" />
              Live Multi-Device Sync (`{FIRESTORE_DATABASE_ID}`)
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span className={`sync-status-dot ${cloudSyncStatus.state}`} />
              <strong style={{ fontSize: 13.5 }}>
                {cloudSyncStatus.state === 'live'
                  ? 'Live Cloud Sync Active'
                  : cloudSyncStatus.state === 'connecting'
                    ? 'Connecting to Firestore…'
                    : cloudSyncStatus.state === 'error'
                      ? 'Sync Warning (using local fallback)'
                      : 'Local Mode (ready for Cloud Sync)'}
              </strong>
            </div>
            {cloudSyncStatus.detail && (
              <p style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                {cloudSyncStatus.detail}
              </p>
            )}
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              When <code>VITE_FIREBASE_*</code> keys are set in <code>.env.local</code> or Cloud
              Run <strong>Variables &amp; Secrets</strong>, Lounge chat, Game Night Polls, Want to
              Play badges, Photos of Us Playing, Plays, and Google accounts sync live across every
              device via Firestore <code>{FIRESTORE_DATABASE_ID}</code>.
            </p>
          </section>

          {/* SHELF LOCATIONS (OWNER ONLY) */}
          {isOwner && (
          <section className="panel">
            <h2 className="panel-title">
              <MapPin size={17} color="var(--accent-primary)" />
              Shelf Locations
            </h2>
            <form onSubmit={handleAddLocation} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                className="input"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="e.g. Basement Shelf · C3"
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                <Plus size={14} /> Add
              </button>
            </form>
            <div className="tag-row">
              {settings.savedLocations.map((loc) => (
                <span key={loc} className="tag-pill" style={{ display: 'inline-flex', gap: 6, padding: '4px 10px' }}>
                  {loc}
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                    onClick={() =>
                      onUpdateSettings({
                        savedLocations: settings.savedLocations.filter((l) => l !== loc),
                      })
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </section>
          )}

          {/* SAVED TAGS (OWNER ONLY) */}
          {isOwner && (
          <section className="panel">
            <h2 className="panel-title">
              <Tag size={17} color="var(--accent-primary)" />
              Saved Custom Tags
            </h2>
            <form onSubmit={handleAddTag} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                className="input"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="e.g. Date Night, Solo, Quick"
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                <Plus size={14} /> Add
              </button>
            </form>
            <div className="tag-row">
              {settings.savedTags.map((tag) => (
                <span key={tag} className="tag-pill accent" style={{ display: 'inline-flex', gap: 6, padding: '4px 10px' }}>
                  #{tag}
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit' }}
                    onClick={() =>
                      onUpdateSettings({
                        savedTags: settings.savedTags.filter((t) => t !== tag),
                      })
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </section>
          )}

          {/* BLOCKED USERS & ACCOUNT PRIVACY */}
          <section className="panel">
            <h2 className="panel-title">
              <Ban size={17} color="var(--accent-danger)" />
              Privacy, Blocks & Reset
            </h2>
            {myBlocks.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                  Blocked Users ({myBlocks.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {myBlocks.map((b) => {
                    const u = db.users.find((x) => x.id === b.blockedId);
                    return (
                      <div key={b.id} className="resource-row">
                        <span>@{u?.username || b.blockedId}</span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onUnblockUser(b.blockedId)}
                        >
                          Unblock
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {currentUser && currentUser.role !== 'owner' && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={onRequestDeleteAccount}
                >
                  <Trash2 size={14} /> Delete My Account & All Content
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={onRequestResetSampleData}
                >
                  <RotateCcw size={14} /> Reset to Sample Data
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
