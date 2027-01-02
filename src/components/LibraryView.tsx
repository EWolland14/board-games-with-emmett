import { useMemo, useState } from 'react';
import {
  Dices,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { Game, PlaySession, WantToPlayEntry } from '../types/models';
import { getCompletedPlays } from '../utils/stats';
import { GameCard } from './GameCard';

interface LibraryViewProps {
  games: Game[];
  plays: PlaySession[];
  wantToPlay: WantToPlayEntry[];
  myUnplayedGameIds: Set<string>;
  thumbs: Record<string, string>;
  viewMode: 'grid' | 'list';
  canManageLibrary: boolean;
  onViewModeChange: (mode: 'grid' | 'list') => void;
  onSelectGame: (gameId: string) => void;
  onToggleUnplayed: (gameId: string) => void;
  onAddGame: () => void;
  onOpenTonightPicker: () => void;
  onQuickUploadCover: (game: Game, file: File) => void;
}

type SimpleSort =
  | 'title'
  | 'playtimeMinutes'
  | 'complexityAsc'
  | 'complexityDesc'
  | 'wantToPlay'
  | 'playCount';

type ComplexityOption = 'all' | 'rankAsc' | 'rankDesc' | 'light' | 'medium' | 'heavy';

export function LibraryView({
  games,
  plays,
  wantToPlay,
  myUnplayedGameIds,
  thumbs,
  viewMode,
  canManageLibrary,
  onViewModeChange,
  onSelectGame,
  onToggleUnplayed,
  onAddGame,
  onOpenTonightPicker,
  onQuickUploadCover,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [playerCount, setPlayerCount] = useState<number | null>(null);
  const [maxTime, setMaxTime] = useState<number | null>(null);
  const [complexityMode, setComplexityMode] = useState<ComplexityOption>('all');
  const [minComplexity, setMinComplexity] = useState<number | null>(null);
  const [maxComplexity, setMaxComplexity] = useState<number | null>(null);
  const [coopOnly, setCoopOnly] = useState(false);
  const [wantedOnly, setWantedOnly] = useState(false);
  const [unplayedOnly, setUnplayedOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'owned' | 'wishlist' | 'all'>('owned');
  const [selectedMechanic, setSelectedMechanic] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SimpleSort>('title');
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);

  const playCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of getCompletedPlays(plays)) {
      map.set(p.gameId, (map.get(p.gameId) ?? 0) + 1);
    }
    return map;
  }, [plays]);

  const wantCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of wantToPlay) {
      map.set(w.gameId, (map.get(w.gameId) ?? 0) + 1);
    }
    return map;
  }, [wantToPlay]);

  const mechanicsList = useMemo(() => {
    const set = new Set<string>();
    for (const g of games) g.mechanics.forEach((m) => set.add(m));
    return Array.from(set).sort();
  }, [games]);

  const wishlistCount = useMemo(
    () => games.filter((g) => g.status === 'wishlist').length,
    [games]
  );

  const hasActiveFilters = Boolean(
    search.trim() ||
      playerCount !== null ||
      maxTime !== null ||
      complexityMode !== 'all' ||
      minComplexity !== null ||
      maxComplexity !== null ||
      coopOnly ||
      wantedOnly ||
      unplayedOnly ||
      statusFilter !== 'owned' ||
      selectedMechanic !== 'all'
  );

  const clearFilters = () => {
    setSearch('');
    setPlayerCount(null);
    setMaxTime(null);
    setComplexityMode('all');
    setMinComplexity(null);
    setMaxComplexity(null);
    setCoopOnly(false);
    setWantedOnly(false);
    setUnplayedOnly(false);
    setStatusFilter('owned');
    setSelectedMechanic('all');
    if (sortBy === 'complexityAsc' || sortBy === 'complexityDesc') {
      setSortBy('title');
    }
  };

  const isRankingByComplexity =
    complexityMode === 'rankAsc' ||
    complexityMode === 'rankDesc' ||
    sortBy === 'complexityAsc' ||
    sortBy === 'complexityDesc';

  const visibleGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games
      .filter((g) => {
        if (statusFilter === 'owned' && g.status !== 'owned') return false;
        if (statusFilter === 'wishlist' && g.status !== 'wishlist') return false;
        if (playerCount !== null && (playerCount < g.minPlayers || playerCount > g.maxPlayers)) {
          return false;
        }
        if (maxTime !== null && g.playtimeMinutes > maxTime) return false;

        // Complexity category filter (rankAsc / rankDesc include all games and rank them)
        if (complexityMode === 'light' || complexityMode === 'medium' || complexityMode === 'heavy') {
          if (g.complexity === null) return false;
          if (complexityMode === 'light' && g.complexity > 2.05) return false;
          if (complexityMode === 'medium' && (g.complexity <= 2.05 || g.complexity > 3.2)) {
            return false;
          }
          if (complexityMode === 'heavy' && g.complexity <= 3.2) return false;
        }

        // Exact min/max complexity filter (optional in More Filters)
        if (minComplexity !== null && (g.complexity === null || g.complexity < minComplexity)) {
          return false;
        }
        if (maxComplexity !== null && (g.complexity === null || g.complexity > maxComplexity)) {
          return false;
        }

        if (coopOnly && !g.isCooperative) return false;
        if (wantedOnly && (wantCounts.get(g.id) ?? 0) === 0) return false;
        if (unplayedOnly && !myUnplayedGameIds.has(g.id)) return false;
        if (selectedMechanic !== 'all' && !g.mechanics.includes(selectedMechanic)) return false;

        if (q) {
          const hay = [
            g.title,
            g.publisher,
            ...g.designers,
            ...g.mechanics,
            ...g.themes,
            ...g.customTags,
            g.shortDescription,
            g.notes,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const effectiveSort: SimpleSort =
          complexityMode === 'rankAsc'
            ? 'complexityAsc'
            : complexityMode === 'rankDesc'
              ? 'complexityDesc'
              : sortBy;
        switch (effectiveSort) {
          case 'playtimeMinutes':
            return a.playtimeMinutes - b.playtimeMinutes;
          case 'complexityAsc':
            return (a.complexity ?? 99) - (b.complexity ?? 99) || a.title.localeCompare(b.title);
          case 'complexityDesc':
            return (b.complexity ?? 0) - (a.complexity ?? 0) || a.title.localeCompare(b.title);
          case 'wantToPlay':
            return (wantCounts.get(b.id) ?? 0) - (wantCounts.get(a.id) ?? 0) || a.title.localeCompare(b.title);
          case 'playCount':
            return (playCounts.get(b.id) ?? 0) - (playCounts.get(a.id) ?? 0);
          default:
            return a.title.localeCompare(b.title);
        }
      });
  }, [
    games,
    search,
    playerCount,
    maxTime,
    complexityMode,
    minComplexity,
    maxComplexity,
    coopOnly,
    wantedOnly,
    unplayedOnly,
    myUnplayedGameIds,
    statusFilter,
    selectedMechanic,
    sortBy,
    playCounts,
    wantCounts,
  ]);

  return (
    <div>
      {/* MINIMALIST TOOLBAR */}
      <div className="toolbar" style={{ marginBottom: 16 }}>
        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="search"
            className="input search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search games…"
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

        <select
          aria-label="Filter by player count"
          className="select"
          style={{ width: 'auto', padding: '8px 11px', fontSize: 13.5 }}
          value={playerCount ?? ''}
          onChange={(e) => setPlayerCount(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">Any players</option>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <option key={n} value={n}>
              Fits {n} {n === 1 ? 'player' : 'players'}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by max playtime"
          className="select"
          style={{ width: 'auto', padding: '8px 11px', fontSize: 13.5 }}
          value={maxTime ?? ''}
          onChange={(e) => setMaxTime(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">Any length</option>
          <option value="30">≤ 30 min</option>
          <option value="45">≤ 45 min</option>
          <option value="60">≤ 1 hour</option>
          <option value="120">≤ 2 hours</option>
        </select>

        <select
          aria-label="Rank or filter by complexity"
          className="select"
          style={{ width: 'auto', padding: '8px 11px', fontSize: 13.5 }}
          value={complexityMode}
          onChange={(e) => {
            const val = e.target.value as ComplexityOption;
            setComplexityMode(val);
            setMinComplexity(null);
            setMaxComplexity(null);
            if (val === 'rankAsc') setSortBy('complexityAsc');
            else if (val === 'rankDesc') setSortBy('complexityDesc');
            else if (val === 'light' || val === 'medium' || val === 'heavy') {
              if (sortBy === 'title') setSortBy('complexityAsc');
            } else if (sortBy === 'complexityAsc' || sortBy === 'complexityDesc') {
              setSortBy('title');
            }
          }}
        >
          <option value="all">Any complexity</option>
          <optgroup label="Rank All Games">
            <option value="rankAsc">Rank: Easiest → Hardest</option>
            <option value="rankDesc">Rank: Hardest → Easiest</option>
          </optgroup>
          <optgroup label="Filter by Tier">
            <option value="light">Light (≤ 2.0)</option>
            <option value="medium">Medium (2.1 – 3.2)</option>
            <option value="heavy">Heavy (3.2+)</option>
          </optgroup>
        </select>

        <select
          aria-label="Sort games"
          className="select"
          style={{ width: 'auto', padding: '8px 11px', fontSize: 13.5 }}
          value={sortBy}
          onChange={(e) => {
            const nextSort = e.target.value as SimpleSort;
            setSortBy(nextSort);
            if (nextSort === 'complexityAsc' && complexityMode === 'all') {
              setComplexityMode('rankAsc');
            } else if (nextSort === 'complexityDesc' && complexityMode === 'all') {
              setComplexityMode('rankDesc');
            } else if (
              nextSort !== 'complexityAsc' &&
              nextSort !== 'complexityDesc' &&
              (complexityMode === 'rankAsc' || complexityMode === 'rankDesc')
            ) {
              setComplexityMode('all');
            }
          }}
        >
          <option value="title">A – Z</option>
          <option value="playtimeMinutes">Shortest first</option>
          <option value="complexityAsc">Complexity: Lightest first</option>
          <option value="complexityDesc">Complexity: Heaviest first</option>
          <option value="wantToPlay">Most wanted by group</option>
          <option value="playCount">Most played</option>
        </select>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onOpenTonightPicker}
          title="Help pick a game for tonight"
        >
          <Sparkles size={14} />
          Pick Tonight
        </button>

        <button
          type="button"
          className={`btn btn-sm ${moreFiltersOpen ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setMoreFiltersOpen((v) => !v)}
        >
          <SlidersHorizontal size={14} />
          Filters
        </button>

        <div className="segmented" role="group" aria-label="View layout">
          <button
            type="button"
            className={`segmented-btn${viewMode === 'grid' ? ' active' : ''}`}
            onClick={() => onViewModeChange('grid')}
            aria-label="Grid view"
          >
            <LayoutGrid size={14} />
          </button>
          <button
            type="button"
            className={`segmented-btn${viewMode === 'list' ? ' active' : ''}`}
            onClick={() => onViewModeChange('list')}
            aria-label="List view"
          >
            <List size={14} />
          </button>
        </div>
      </div>

      {/* OPTIONAL COLLAPSIBLE EXTRA FILTERS (EXACT COMPLEXITY RANGE, MECHANICS, CO-OP) */}
      {moreFiltersOpen && (
        <div
          className="filter-panel"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Complexity (1–5):
            </span>
            <input
              type="number"
              min={1}
              max={5}
              step={0.1}
              className="input"
              style={{ width: 74, padding: '6px 8px', fontSize: 13 }}
              placeholder="Min"
              value={minComplexity ?? ''}
              onChange={(e) => {
                setComplexityMode('all');
                setMinComplexity(e.target.value ? Number(e.target.value) : null);
              }}
            />
            <span style={{ color: 'var(--text-muted)' }}>–</span>
            <input
              type="number"
              min={1}
              max={5}
              step={0.1}
              className="input"
              style={{ width: 74, padding: '6px 8px', fontSize: 13 }}
              placeholder="Max"
              value={maxComplexity ?? ''}
              onChange={(e) => {
                setComplexityMode('all');
                setMaxComplexity(e.target.value ? Number(e.target.value) : null);
              }}
            />
          </div>

          <select
            className="select"
            style={{ width: 'auto', padding: '7px 10px', fontSize: 13 }}
            value={selectedMechanic}
            onChange={(e) => setSelectedMechanic(e.target.value)}
          >
            <option value="all">All mechanics</option>
            {mechanicsList.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <label className="checkbox-row" style={{ padding: '6px 10px' }}>
            <input
              type="checkbox"
              checked={coopOnly}
              onChange={(e) => setCoopOnly(e.target.checked)}
            />
            <span>Co-op only</span>
          </label>

          <label className="checkbox-row" style={{ padding: '6px 10px' }}>
            <input
              type="checkbox"
              checked={wantedOnly}
              onChange={(e) => setWantedOnly(e.target.checked)}
            />
            <span>Want to Play only</span>
          </label>

          <label className="checkbox-row" style={{ padding: '6px 10px' }}>
            <input
              type="checkbox"
              checked={unplayedOnly}
              onChange={(e) => setUnplayedOnly(e.target.checked)}
            />
            <span>★ Haven’t Played Yet</span>
          </label>

          {wishlistCount > 0 && (
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn${statusFilter === 'owned' ? ' active' : ''}`}
                onClick={() => setStatusFilter('owned')}
              >
                Owned
              </button>
              <button
                type="button"
                className={`segmented-btn${statusFilter === 'wishlist' ? ' active' : ''}`}
                onClick={() => setStatusFilter('wishlist')}
              >
                Wishlist ({wishlistCount})
              </button>
              <button
                type="button"
                className={`segmented-btn${statusFilter === 'all' ? ' active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                All
              </button>
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={clearFilters}
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* SUBTLE COUNT LINE + CLEAR STAR LEGEND */}
      <div className="table-caption">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span>
            Showing <strong>{visibleGames.length}</strong>{' '}
            {visibleGames.length === 1 ? 'game' : 'games'}
            {isRankingByComplexity
              ? sortBy === 'complexityDesc' || complexityMode === 'rankDesc'
                ? ' · Ranked #1 hardest → easiest by complexity'
                : ' · Ranked #1 easiest → hardest by complexity'
              : ''}
            {canManageLibrary ? ' · Hover any card to upload cover art' : ''}
          </span>
          <button
            type="button"
            className={`star-legend-chip${unplayedOnly ? ' active' : ''}`}
            onClick={() => setUnplayedOnly((v) => !v)}
            title="Click to filter to games you starred as Haven't Played Yet"
          >
            <Star size={11} fill="currentColor" />
            <span>
              ★ = Haven’t played yet
              {myUnplayedGameIds.size > 0 ? ` (${myUnplayedGameIds.size})` : ''}
            </span>
          </button>
        </div>
        {hasActiveFilters && !moreFiltersOpen && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
            Reset filters
          </button>
        )}
      </div>

      {/* SHELF GRID OR LIST */}
      {visibleGames.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <Dices size={24} />
          </div>
          <h3>No games match</h3>
          <p>Try clearing a filter or adjusting the complexity range.</p>
          {hasActiveFilters ? (
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>
              Clear Filters
            </button>
          ) : (
            canManageLibrary && (
              <button type="button" className="btn btn-primary" onClick={onAddGame}>
                <Plus size={16} /> Add Game
              </button>
            )
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="minimal-grid">
          {visibleGames.map((game, idx) => (
            <GameCard
              key={game.id}
              game={game}
              playCount={playCounts.get(game.id) ?? 0}
              wantCount={wantCounts.get(game.id) ?? 0}
              isUnplayed={myUnplayedGameIds.has(game.id)}
              complexityRank={isRankingByComplexity ? idx + 1 : undefined}
              thumbSrc={thumbs[game.id]}
              viewMode="grid"
              canEditCover={canManageLibrary}
              onSelect={onSelectGame}
              onToggleUnplayed={onToggleUnplayed}
              onQuickUploadCover={onQuickUploadCover}
            />
          ))}
        </div>
      ) : (
        <div className="game-list">
          {visibleGames.map((game, idx) => (
            <GameCard
              key={game.id}
              game={game}
              playCount={playCounts.get(game.id) ?? 0}
              wantCount={wantCounts.get(game.id) ?? 0}
              isUnplayed={myUnplayedGameIds.has(game.id)}
              complexityRank={isRankingByComplexity ? idx + 1 : undefined}
              thumbSrc={thumbs[game.id]}
              viewMode="list"
              onSelect={onSelectGame}
              onToggleUnplayed={onToggleUnplayed}
            />
          ))}
        </div>
      )}
    </div>
  );
}
