import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  CheckCircle2,
  ClipboardList,
  Dices,
  Heart,
  Moon,
  Plus,
  Settings,
  Sun,
} from 'lucide-react';
import type {
  ActivePage,
  AppSettings,
  Game,
  Player,
  ShelfDatabase,
} from './types/models';
import { loadDatabase, saveDatabase } from './storage/localStore';
import {
  clearAllCoverRecords,
  deleteCoverRecord,
  getAllCoverThumbnails,
} from './storage/imageStore';
import { createSampleDatabase } from './data/sampleData';
import { LibraryView } from './components/LibraryView';
import { GameDetailView } from './components/GameDetailView';
import { GameFormModal } from './components/GameFormModal';
import { SettingsView } from './components/SettingsView';
import { ConfirmDialog } from './components/ConfirmDialog';

export function App() {
  const [db, setDb] = useState<ShelfDatabase>(() => loadDatabase());
  const [activePage, setActivePage] = useState<ActivePage>('library');
  const [returnPage, setReturnPage] = useState<'library' | 'wishlist'>('library');
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [formDefaultStatus, setFormDefaultStatus] = useState<'owned' | 'wishlist'>('owned');

  // Confirmation dialogs
  const [pendingDeleteGame, setPendingDeleteGame] = useState<Game | null>(null);
  const [pendingDeletePlayer, setPendingDeletePlayer] = useState<Player | null>(null);
  const [pendingResetData, setPendingResetData] = useState(false);

  // Autosave status & toast
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Apply light/dark theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', db.settings.theme);
  }, [db.settings.theme]);

  // Autosave to localStorage whenever db changes
  useEffect(() => {
    const res = saveDatabase(db);
    setSaveError(res.ok ? null : res.error ?? 'Autosave failed');
  }, [db]);

  // Preload cached cover thumbnails from IndexedDB on mount
  useEffect(() => {
    getAllCoverThumbnails().then(setThumbs);
  }, []);

  // Close modals on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingDeleteGame) setPendingDeleteGame(null);
        else if (pendingDeletePlayer) setPendingDeletePlayer(null);
        else if (pendingResetData) setPendingResetData(false);
        else if (formOpen) setFormOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDeleteGame, pendingDeletePlayer, pendingResetData, formOpen]);

  const ownedCount = useMemo(
    () => db.games.filter((g) => g.status === 'owned').length,
    [db.games]
  );
  const wishlistCount = useMemo(
    () => db.games.filter((g) => g.status === 'wishlist').length,
    [db.games]
  );

  const selectedGame = useMemo(
    () => (selectedGameId ? db.games.find((g) => g.id === selectedGameId) ?? null : null),
    [db.games, selectedGameId]
  );

  const openGameDetail = (gameId: string) => {
    if (activePage === 'library' || activePage === 'wishlist') {
      setReturnPage(activePage);
    }
    setSelectedGameId(gameId);
    setActivePage('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAddModal = (defaultStatus: 'owned' | 'wishlist' = 'owned') => {
    setEditingGame(null);
    setFormDefaultStatus(defaultStatus);
    setFormOpen(true);
  };

  const openEditModal = (game: Game) => {
    setEditingGame(game);
    setFormDefaultStatus(game.status === 'wishlist' ? 'wishlist' : 'owned');
    setFormOpen(true);
  };

  const handleSaveGame = (saved: Game, updatedThumbUrl?: string | null) => {
    setDb((prev) => {
      const exists = prev.games.some((g) => g.id === saved.id);
      const nextGames = exists
        ? prev.games.map((g) => (g.id === saved.id ? saved : g))
        : [saved, ...prev.games];

      // Auto-register any newly typed shelf location or custom tag in settings
      const nextLocations =
        saved.location &&
        saved.status === 'owned' &&
        !prev.settings.savedLocations.includes(saved.location)
          ? [...prev.settings.savedLocations, saved.location]
          : prev.settings.savedLocations;

      const mergedTags = Array.from(
        new Set([...prev.settings.savedTags, ...saved.customTags])
      );

      return {
        ...prev,
        games: nextGames,
        settings: {
          ...prev.settings,
          savedLocations: nextLocations,
          savedTags: mergedTags,
        },
      };
    });

    if (updatedThumbUrl !== undefined) {
      setThumbs((prev) => {
        const next = { ...prev };
        if (updatedThumbUrl) next[saved.id] = updatedThumbUrl;
        else delete next[saved.id];
        return next;
      });
    }

    setFormOpen(false);
    showToast(editingGame ? `Updated "${saved.title}"` : `Added "${saved.title}" to shelf`);
  };

  const confirmDeleteGame = async () => {
    if (!pendingDeleteGame) return;
    const target = pendingDeleteGame;
    setPendingDeleteGame(null);

    await deleteCoverRecord(target.id);
    setThumbs((prev) => {
      const next = { ...prev };
      delete next[target.id];
      return next;
    });

    setDb((prev) => ({
      ...prev,
      games: prev.games
        .filter((g) => g.id !== target.id)
        // Unlink any expansion that referenced the deleted base game
        .map((g) => (g.baseGameId === target.id ? { ...g, baseGameId: null } : g)),
    }));

    if (selectedGameId === target.id) {
      setSelectedGameId(null);
      setActivePage(returnPage);
    }
    showToast(`Deleted "${target.title}"`);
  };

  const handleMarkOwned = (game: Game) => {
    const updated: Game = {
      ...game,
      status: 'owned',
      purchaseDate: game.purchaseDate || new Date().toISOString().slice(0, 10),
      condition: game.condition === 'Unopened' ? 'Mint' : game.condition,
      location: game.location === 'Wishlist' ? '' : game.location,
      updatedAt: new Date().toISOString(),
    };
    setDb((prev) => ({
      ...prev,
      games: prev.games.map((g) => (g.id === game.id ? updated : g)),
    }));
    showToast(`Moved "${game.title}" to Owned Shelf`);
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setDb((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleAddPlayer = (name: string, color: string) => {
    const newPlayer: Player = {
      id: `player-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      color,
    };
    setDb((prev) => ({
      ...prev,
      players: [...prev.players, newPlayer],
    }));
    showToast(`Added player "${name}"`);
  };

  const confirmDeletePlayer = () => {
    if (!pendingDeletePlayer) return;
    const target = pendingDeletePlayer;
    setPendingDeletePlayer(null);
    setDb((prev) => ({
      ...prev,
      players: prev.players.filter((p) => p.id !== target.id),
      games: prev.games.map((g) => {
        if (!(target.id in g.playerRatings)) return g;
        const nextRatings = { ...g.playerRatings };
        delete nextRatings[target.id];
        return { ...g, playerRatings: nextRatings };
      }),
    }));
    showToast(`Removed player "${target.name}"`);
  };

  const confirmResetSampleData = async () => {
    setPendingResetData(false);
    await clearAllCoverRecords();
    setThumbs({});
    const fresh = createSampleDatabase();
    fresh.settings.theme = db.settings.theme;
    setDb(fresh);
    setSelectedGameId(null);
    setActivePage('library');
    showToast('Reset to 10 sample board games');
  };

  const toggleTheme = () => {
    handleUpdateSettings({
      theme: db.settings.theme === 'light' ? 'dark' : 'light',
    });
  };

  const navItems: {
    id: ActivePage;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    soon?: string;
  }[] = [
    { id: 'library', label: 'Library', icon: <BookMarked size={18} />, badge: ownedCount },
    { id: 'wishlist', label: 'Wishlist', icon: <Heart size={18} />, badge: wishlistCount },
    { id: 'log-play', label: 'Log a Play', icon: <ClipboardList size={18} />, soon: 'Phase 4' },
    { id: 'stats', label: 'Stats Dashboard', icon: <BarChart3 size={18} />, soon: 'Phase 5' },
    { id: 'settings', label: 'Settings', icon: <Settings size={18} /> },
  ];

  return (
    <div className="app-shell">
      {/* DESKTOP SIDEBAR */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Dices size={20} />
          </div>
          <div>
            <div className="brand-title">Emmett's Shelf</div>
            <div className="brand-subtitle">Board Game Tracker</div>
          </div>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          {navItems.map((item) => {
            const isActive =
              activePage === item.id ||
              (activePage === 'detail' && returnPage === item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item${isActive ? ' active' : ''}`}
                onClick={() => setActivePage(item.id)}
              >
                <span className="nav-item-left">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="nav-badge">{item.badge}</span>
                )}
                {item.soon && <span className="nav-pill-soon">{item.soon}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={() =>
              openAddModal(activePage === 'wishlist' ? 'wishlist' : 'owned')
            }
          >
            <Plus size={16} />
            Add Game
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ width: '100%' }}
            onClick={toggleTheme}
          >
            {db.settings.theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            {db.settings.theme === 'light' ? 'Dark Mode' : 'Light Mode'}
          </button>

          <div className="autosave-pill" title={saveError ?? 'Stored locally in browser'}>
            <span
              className="autosave-dot"
              style={{
                background: saveError ? 'var(--accent-danger)' : 'var(--accent-primary)',
              }}
            />
            <span>{saveError ? 'Storage warning' : 'Autosaved locally'}</span>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="main-area">
        {/* MOBILE TOP BAR */}
        <header className="mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div className="brand-mark" style={{ width: 32, height: 32 }}>
              <Dices size={17} />
            </div>
            <span className="brand-title">Emmett's Shelf</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {db.settings.theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                openAddModal(activePage === 'wishlist' ? 'wishlist' : 'owned')
              }
            >
              <Plus size={15} />
              Add
            </button>
          </div>
        </header>

        <main className="main-content">
          {activePage === 'library' && (
            <LibraryView
              mode="library"
              games={db.games}
              thumbs={thumbs}
              viewMode={db.settings.defaultView}
              onViewModeChange={(mode) => handleUpdateSettings({ defaultView: mode })}
              onSelectGame={openGameDetail}
              onAddGame={() => openAddModal('owned')}
            />
          )}

          {activePage === 'wishlist' && (
            <LibraryView
              mode="wishlist"
              games={db.games}
              thumbs={thumbs}
              viewMode={db.settings.defaultView}
              onViewModeChange={(mode) => handleUpdateSettings({ defaultView: mode })}
              onSelectGame={openGameDetail}
              onAddGame={() => openAddModal('wishlist')}
            />
          )}

          {activePage === 'detail' && selectedGame && (
            <GameDetailView
              game={selectedGame}
              allGames={db.games}
              players={db.players}
              thumbSrc={thumbs[selectedGame.id]}
              onBack={() => setActivePage(returnPage)}
              onEdit={openEditModal}
              onDelete={(g) => setPendingDeleteGame(g)}
              onSelectGame={openGameDetail}
              onMarkOwned={handleMarkOwned}
            />
          )}

          {activePage === 'log-play' && (
            <div className="empty-state">
              <div className="empty-state-icon">
                <ClipboardList size={26} />
              </div>
              <h3>Play Logging Arrives in Phase 4</h3>
              <p>
                Soon you will be able to log plays with a built-in timer, pre-filled
                recent players, co-op outcomes, scores, expansions used, house rules,
                and session photos.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setActivePage('library')}
              >
                Back to Library
              </button>
            </div>
          )}

          {activePage === 'stats' && (
            <div className="empty-state">
              <div className="empty-state-icon">
                <BarChart3 size={26} />
              </div>
              <h3>Stats Dashboard & Recaps Arrive in Phase 5</h3>
              <p>
                Your total hours, win rates, cost-per-play value rankings, rating vs.
                play count scatter plot, "What should I play tonight?" picker, and
                exportable monthly/yearly recaps will live here.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setActivePage('library')}
              >
                Back to Library
              </button>
            </div>
          )}

          {activePage === 'settings' && (
            <SettingsView
              players={db.players}
              settings={db.settings}
              onAddPlayer={handleAddPlayer}
              onDeletePlayer={(p) => setPendingDeletePlayer(p)}
              onUpdateSettings={handleUpdateSettings}
              onRequestResetSampleData={() => setPendingResetData(true)}
            />
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAV */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const isActive =
            activePage === item.id ||
            (activePage === 'detail' && returnPage === item.id);
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn${isActive ? ' active' : ''}`}
              onClick={() => setActivePage(item.id)}
            >
              {item.icon}
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* ADD / EDIT GAME MODAL */}
      <GameFormModal
        open={formOpen}
        initialGame={editingGame}
        defaultStatus={formDefaultStatus}
        allGames={db.games}
        players={db.players}
        savedLocations={db.settings.savedLocations}
        savedTags={db.settings.savedTags}
        existingThumbSrc={editingGame ? thumbs[editingGame.id] : undefined}
        onSave={handleSaveGame}
        onClose={() => setFormOpen(false)}
      />

      {/* DELETE GAME CONFIRMATION */}
      <ConfirmDialog
        open={Boolean(pendingDeleteGame)}
        title="Delete Game?"
        message={
          pendingDeleteGame
            ? `Are you sure you want to permanently remove "${pendingDeleteGame.title}" from your shelf? Its cached cover image will also be removed.`
            : ''
        }
        confirmLabel="Delete Game"
        danger
        onConfirm={confirmDeleteGame}
        onCancel={() => setPendingDeleteGame(null)}
      />

      {/* DELETE PLAYER CONFIRMATION */}
      <ConfirmDialog
        open={Boolean(pendingDeletePlayer)}
        title="Remove Player?"
        message={
          pendingDeletePlayer
            ? `Remove "${pendingDeletePlayer.name}" from your saved players list? Any individual game ratings saved for them will also be cleared.`
            : ''
        }
        confirmLabel="Remove Player"
        danger
        onConfirm={confirmDeletePlayer}
        onCancel={() => setPendingDeletePlayer(null)}
      />

      {/* RESET SAMPLE DATA CONFIRMATION */}
      <ConfirmDialog
        open={pendingResetData}
        title="Reset to Sample Data?"
        message="This will replace your current local collection and cached cover images with the 10 built-in sample games. This cannot be undone."
        confirmLabel="Reset Shelf"
        danger
        onConfirm={confirmResetSampleData}
        onCancel={() => setPendingResetData(false)}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} color="var(--accent-primary)" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
export default App;
