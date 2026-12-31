import { useMemo, useState } from 'react';
import {
  Dices,
  Heart,
  LayoutGrid,
  List,
  Plus,
  Puzzle,
  Search,
  X,
} from 'lucide-react';
import type { Game } from '../types/models';
import { GameCard } from './GameCard';

interface LibraryViewProps {
  mode: 'library' | 'wishlist';
  games: Game[];
  thumbs: Record<string, string>;
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  onSelectGame: (gameId: string) => void;
  onAddGame: () => void;
}

export function LibraryView({
  mode,
  games,
  thumbs,
  viewMode,
  onViewModeChange,
  onSelectGame,
  onAddGame,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [showExpansions, setShowExpansions] = useState(true);

  const gameMap = useMemo(() => {
    const map = new Map<string, Game>();
    for (const g of games) map.set(g.id, g);
    return map;
  }, [games]);

  const scopedGames = useMemo(() => {
    return games.filter((g) =>
      mode === 'wishlist' ? g.status === 'wishlist' : g.status !== 'wishlist'
    );
  }, [games, mode]);

  const ownedBaseCount = scopedGames.filter((g) => !g.isExpansion).length;
  const ownedExpansionCount = scopedGames.filter((g) => g.isExpansion).length;

  const visibleGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedGames
      .filter((g) => (showExpansions ? true : !g.isExpansion))
      .filter((g) => {
        if (!q) return true;
        const haystack = [
          g.title,
          g.publisher,
          ...g.designers,
          ...g.mechanics,
          ...g.themes,
          ...g.customTags,
          g.shortDescription,
          g.notes,
          g.location,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [scopedGames, search, showExpansions]);

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">
            {mode === 'wishlist' ? 'Wishlist' : 'Board Game Shelf'}
          </h1>
          <p className="page-subtitle">
            {mode === 'wishlist'
              ? `${scopedGames.length} ${scopedGames.length === 1 ? 'game' : 'games'} on your radar`
              : `${ownedBaseCount} base ${ownedBaseCount === 1 ? 'game' : 'games'} · ${ownedExpansionCount} ${ownedExpansionCount === 1 ? 'expansion' : 'expansions'}`}
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={onAddGame}>
          <Plus size={16} />
          {mode === 'wishlist' ? 'Add to Wishlist' : 'Quick Add Game'}
        </button>
      </header>

      {/* SEARCH & VIEW TOOLBAR */}
      <div className="toolbar">
        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="search"
            className="input search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, designer, publisher, mechanics, tags, or notes…"
            aria-label="Search games"
          />
          {search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearch('')}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {mode === 'library' && ownedExpansionCount > 0 && (
          <button
            type="button"
            className={`toggle-chip${showExpansions ? ' active' : ''}`}
            onClick={() => setShowExpansions((v) => !v)}
          >
            <Puzzle size={14} />
            {showExpansions ? 'Showing Expansions' : 'Expansions Hidden'}
          </button>
        )}

        <div className="segmented" role="group" aria-label="View layout">
          <button
            type="button"
            className={`segmented-btn${viewMode === 'grid' ? ' active' : ''}`}
            onClick={() => onViewModeChange('grid')}
          >
            <LayoutGrid size={14} />
            Grid
          </button>
          <button
            type="button"
            className={`segmented-btn${viewMode === 'list' ? ' active' : ''}`}
            onClick={() => onViewModeChange('list')}
          >
            <List size={14} />
            List
          </button>
        </div>
      </div>

      {/* RESULTS SUMMARY */}
      {search.trim() && (
        <div
          style={{
            marginBottom: 14,
            fontSize: 13.5,
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span>
            Showing <strong>{visibleGames.length}</strong> of {scopedGames.length} for “
            {search.trim()}”
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setSearch('')}
          >
            Clear search
          </button>
        </div>
      )}

      {/* EMPTY STATE OR GAME SHELF */}
      {visibleGames.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            {mode === 'wishlist' ? <Heart size={24} /> : <Dices size={24} />}
          </div>
          <h3>
            {search.trim()
              ? 'No matching games found'
              : mode === 'wishlist'
              ? 'Your wishlist is empty'
              : 'Your shelf is empty'}
          </h3>
          <p>
            {search.trim()
              ? 'Try searching by a different title, designer, mechanic, or shelf location.'
              : mode === 'wishlist'
              ? 'Track games you are eyeing next so you remember them on your next game-store visit.'
              : 'Add your first board game to start building your personal tabletop catalog.'}
          </p>
          {search.trim() ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setSearch('')}
            >
              Clear Search
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onAddGame}>
              <Plus size={16} />
              Add Your First Game
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="game-grid">
          {visibleGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              baseGameTitle={
                game.baseGameId ? gameMap.get(game.baseGameId)?.title : undefined
              }
              thumbSrc={thumbs[game.id]}
              viewMode="grid"
              onSelect={onSelectGame}
            />
          ))}
        </div>
      ) : (
        <div className="game-list">
          {visibleGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              baseGameTitle={
                game.baseGameId ? gameMap.get(game.baseGameId)?.title : undefined
              }
              thumbSrc={thumbs[game.id]}
              viewMode="list"
              onSelect={onSelectGame}
            />
          ))}
        </div>
      )}
    </div>
  );
}
