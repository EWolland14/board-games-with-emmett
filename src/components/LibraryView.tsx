import { useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Bookmark,
  Dices,
  Heart,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CommunityRating,
  FilterPreset,
  FilterState,
  Game,
  GameCondition,
  PlaySession,
  SortField,
} from '../types/models';
import { computeCommunityRatingStats, getCompletedPlays } from '../utils/stats';
import { GameCard } from './GameCard';

interface LibraryViewProps {
  mode: 'library' | 'wishlist';
  games: Game[];
  plays: PlaySession[];
  communityRatings: CommunityRating[];
  presets: FilterPreset[];
  thumbs: Record<string, string>;
  viewMode: 'grid' | 'list';
  canManageLibrary: boolean;
  onViewModeChange: (mode: 'grid' | 'list') => void;
  onSelectGame: (gameId: string) => void;
  onAddGame: () => void;
  onSavePreset: (preset: FilterPreset) => void;
  onDeletePreset: (presetId: string) => void;
}

const DEFAULT_FILTERS: FilterState = {
  search: '',
  playerCount: null,
  bestAtOnly: false,
  minPlaytime: null,
  maxPlaytime: null,
  minComplexity: null,
  maxComplexity: null,
  maxAge: null,
  mechanics: [],
  themes: [],
  customTags: [],
  status: 'all',
  condition: 'all',
  location: 'all',
  minRating: null,
  minCommunityRating: null,
  minCommunityCount: null,
  highlyRatedByMembers: false,
  includeExpansions: true,
  cooperativeOnly: false,
};

const CONDITIONS: GameCondition[] = ['Mint', 'Like New', 'Good', 'Fair', 'Worn', 'Unopened'];

export function LibraryView({
  mode,
  games,
  plays,
  communityRatings,
  presets,
  thumbs,
  viewMode,
  canManageLibrary,
  onViewModeChange,
  onSelectGame,
  onAddGame,
  onSavePreset,
  onDeletePreset,
}: LibraryViewProps) {
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState<SortField>('title');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');

  const gameMap = useMemo(() => {
    const map = new Map<string, Game>();
    for (const g of games) map.set(g.id, g);
    return map;
  }, [games]);

  const playStatsByGame = useMemo(() => {
    const map = new Map<string, { count: number; lastDate: string | null }>();
    for (const p of getCompletedPlays(plays)) {
      const cur = map.get(p.gameId) ?? { count: 0, lastDate: null };
      cur.count += 1;
      if (!cur.lastDate || p.date > cur.lastDate) cur.lastDate = p.date;
      map.set(p.gameId, cur);
    }
    return map;
  }, [plays]);

  const communityStats = useMemo(
    () => computeCommunityRatingStats(communityRatings),
    [communityRatings]
  );

  const scopedGames = useMemo(() => {
    return games.filter((g) => {
      if (mode === 'wishlist') return g.status === 'wishlist';
      if (filters.status === 'all') return g.status !== 'wishlist';
      return g.status === filters.status;
    });
  }, [games, mode, filters.status]);

  // Distinct facet values from collection
  const facets = useMemo(() => {
    const mechanics = new Set<string>();
    const themes = new Set<string>();
    const customTags = new Set<string>();
    const locations = new Set<string>();
    for (const g of games) {
      g.mechanics.forEach((m) => mechanics.add(m));
      g.themes.forEach((t) => themes.add(t));
      g.customTags.forEach((tag) => customTags.add(tag));
      if (g.location) locations.add(g.location);
    }
    return {
      mechanics: Array.from(mechanics).sort(),
      themes: Array.from(themes).sort(),
      customTags: Array.from(customTags).sort(),
      locations: Array.from(locations).sort(),
    };
  }, [games]);

  const updateFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const toggleArrayFilter = (
    key: 'mechanics' | 'themes' | 'customTags',
    val: string
  ) => {
    setFilters((prev) => {
      const list = prev[key];
      const next = list.includes(val) ? list.filter((x) => x !== val) : [...list, val];
      return { ...prev, [key]: next };
    });
  };

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (filters.search.trim()) {
      chips.push({
        key: 'search',
        label: `Search: "${filters.search.trim()}"`,
        clear: () => updateFilter('search', ''),
      });
    }
    if (filters.playerCount !== null) {
      chips.push({
        key: 'players',
        label: filters.bestAtOnly
          ? `Best at ${filters.playerCount}p`
          : `Fits ${filters.playerCount} players`,
        clear: () => setFilters((p) => ({ ...p, playerCount: null, bestAtOnly: false })),
      });
    }
    if (filters.minPlaytime !== null || filters.maxPlaytime !== null) {
      chips.push({
        key: 'playtime',
        label: `Time: ${filters.minPlaytime ?? 0}–${filters.maxPlaytime ?? '∞'}m`,
        clear: () => setFilters((p) => ({ ...p, minPlaytime: null, maxPlaytime: null })),
      });
    }
    if (filters.minComplexity !== null || filters.maxComplexity !== null) {
      chips.push({
        key: 'complexity',
        label: `Weight: ${filters.minComplexity ?? 1}–${filters.maxComplexity ?? 5}`,
        clear: () =>
          setFilters((p) => ({ ...p, minComplexity: null, maxComplexity: null })),
      });
    }
    if (filters.maxAge !== null) {
      chips.push({
        key: 'age',
        label: `Age ≤ ${filters.maxAge}`,
        clear: () => updateFilter('maxAge', null),
      });
    }
    if (filters.condition !== 'all') {
      chips.push({
        key: 'condition',
        label: `Condition: ${filters.condition}`,
        clear: () => updateFilter('condition', 'all'),
      });
    }
    if (filters.location !== 'all') {
      chips.push({
        key: 'location',
        label: `Location: ${filters.location}`,
        clear: () => updateFilter('location', 'all'),
      });
    }
    if (filters.minRating !== null) {
      chips.push({
        key: 'myRating',
        label: `Owner ≥ ${filters.minRating}`,
        clear: () => updateFilter('minRating', null),
      });
    }
    if (filters.minCommunityRating !== null) {
      chips.push({
        key: 'commRating',
        label: `Community ≥ ${filters.minCommunityRating}`,
        clear: () => updateFilter('minCommunityRating', null),
      });
    }
    if (filters.minCommunityCount !== null) {
      chips.push({
        key: 'commCount',
        label: `≥ ${filters.minCommunityCount} ratings`,
        clear: () => updateFilter('minCommunityCount', null),
      });
    }
    if (filters.highlyRatedByMembers) {
      chips.push({
        key: 'highlyRated',
        label: 'Highly rated by members',
        clear: () => updateFilter('highlyRatedByMembers', false),
      });
    }
    if (filters.cooperativeOnly) {
      chips.push({
        key: 'coop',
        label: 'Co-op only',
        clear: () => updateFilter('cooperativeOnly', false),
      });
    }
    if (!filters.includeExpansions) {
      chips.push({
        key: 'exp',
        label: 'Base games only',
        clear: () => updateFilter('includeExpansions', true),
      });
    }
    for (const m of filters.mechanics) {
      chips.push({
        key: `mech-${m}`,
        label: m,
        clear: () => toggleArrayFilter('mechanics', m),
      });
    }
    for (const t of filters.themes) {
      chips.push({
        key: `theme-${t}`,
        label: `Theme: ${t}`,
        clear: () => toggleArrayFilter('themes', t),
      });
    }
    for (const tag of filters.customTags) {
      chips.push({
        key: `tag-${tag}`,
        label: `#${tag}`,
        clear: () => toggleArrayFilter('customTags', tag),
      });
    }
    return chips;
  }, [filters]);

  const visibleGames = useMemo(() => {
    const q = filters.search.trim().toLowerCase();

    const filtered = scopedGames.filter((g) => {
      if (!filters.includeExpansions && g.isExpansion) return false;
      if (filters.cooperativeOnly && !g.isCooperative) return false;

      if (filters.playerCount !== null) {
        const n = filters.playerCount;
        if (filters.bestAtOnly) {
          if (!g.bestPlayerCounts.includes(n)) return false;
        } else {
          // "Fits N players" logic: 2-to-5 game matches when 4 is selected
          if (n < g.minPlayers || n > g.maxPlayers) return false;
        }
      }

      if (filters.minPlaytime !== null && g.playtimeMinutes < filters.minPlaytime) return false;
      if (filters.maxPlaytime !== null && g.playtimeMinutes > filters.maxPlaytime) return false;

      if (filters.minComplexity !== null) {
        if (g.complexity === null || g.complexity < filters.minComplexity) return false;
      }
      if (filters.maxComplexity !== null) {
        if (g.complexity === null || g.complexity > filters.maxComplexity) return false;
      }

      if (filters.maxAge !== null) {
        const age = g.recommendedAge ?? g.boxMinAge;
        if (age !== null && age > filters.maxAge) return false;
      }

      if (filters.condition !== 'all' && g.condition !== filters.condition) return false;
      if (filters.location !== 'all' && g.location !== filters.location) return false;

      if (filters.minRating !== null && (g.myRating === null || g.myRating < filters.minRating)) {
        return false;
      }

      const cStat = communityStats[g.id];
      if (filters.minCommunityRating !== null) {
        if (!cStat || cStat.avg < filters.minCommunityRating) return false;
      }
      if (filters.minCommunityCount !== null) {
        if (!cStat || cStat.count < filters.minCommunityCount) return false;
      }
      if (filters.highlyRatedByMembers) {
        if (!cStat || cStat.avg < 8.0 || cStat.count < 2) return false;
      }

      if (
        filters.mechanics.length > 0 &&
        !filters.mechanics.every((m) => g.mechanics.includes(m))
      ) {
        return false;
      }
      if (filters.themes.length > 0 && !filters.themes.every((t) => g.themes.includes(t))) {
        return false;
      }
      if (
        filters.customTags.length > 0 &&
        !filters.customTags.every((t) => g.customTags.includes(t))
      ) {
        return false;
      }

      if (q) {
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
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title) * dir;
        case 'myRating':
          return ((a.myRating ?? -1) - (b.myRating ?? -1)) * dir;
        case 'communityRating':
          return (
            ((communityStats[a.id]?.avg ?? -1) - (communityStats[b.id]?.avg ?? -1)) * dir
          );
        case 'playCount':
          return (
            ((playStatsByGame.get(a.id)?.count ?? 0) -
              (playStatsByGame.get(b.id)?.count ?? 0)) *
            dir
          );
        case 'lastPlayed': {
          const da = playStatsByGame.get(a.id)?.lastDate ?? '';
          const db = playStatsByGame.get(b.id)?.lastDate ?? '';
          return da.localeCompare(db) * dir;
        }
        case 'playtimeMinutes':
          return (a.playtimeMinutes - b.playtimeMinutes) * dir;
        case 'complexity':
          return ((a.complexity ?? 0) - (b.complexity ?? 0)) * dir;
        case 'purchaseDate':
          return ((a.purchaseDate ?? '').localeCompare(b.purchaseDate ?? '')) * dir;
        case 'pricePaid':
          return ((a.pricePaid ?? -1) - (b.pricePaid ?? -1)) * dir;
        default:
          return 0;
      }
    });
  }, [scopedGames, filters, sortBy, sortDir, communityStats, playStatsByGame]);

  const applyPreset = (preset: FilterPreset) => {
    setFilters({ ...DEFAULT_FILTERS, ...preset.filters });
    setSortBy(preset.sortBy);
    setSortDir(preset.sortDir);
  };

  const handleSaveCurrentPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const name = presetName.trim();
    if (!name) return;
    onSavePreset({
      id: `preset-${Date.now()}`,
      name,
      filters: { ...filters },
      sortBy,
      sortDir,
    });
    setPresetName('');
    setSavingPreset(false);
  };

  const ownedBaseCount = scopedGames.filter((g) => !g.isExpansion).length;
  const ownedExpansionCount = scopedGames.filter((g) => g.isExpansion).length;

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">
            {mode === 'wishlist' ? 'Wishlist' : 'Board Game Shelf'}
          </h1>
          <p className="page-subtitle">
            {mode === 'wishlist'
              ? `${scopedGames.length} ${scopedGames.length === 1 ? 'game' : 'games'} on Emmett’s radar`
              : `${ownedBaseCount} base games · ${ownedExpansionCount} expansions · showing ${visibleGames.length}`}
          </p>
        </div>

        {canManageLibrary && (
          <button type="button" className="btn btn-primary" onClick={onAddGame}>
            <Plus size={16} />
            {mode === 'wishlist' ? 'Add to Wishlist' : 'Quick Add Game'}
          </button>
        )}
      </header>

      {/* SAVED FILTER PRESETS BAR */}
      {mode === 'library' && (
        <div className="preset-bar">
          <span className="preset-bar-label">
            <Bookmark size={13} />
            Presets:
          </span>
          {presets.map((preset) => (
            <div key={preset.id} className="preset-chip">
              <button
                type="button"
                className="preset-chip-btn"
                onClick={() => applyPreset(preset)}
              >
                <Sparkles size={12} />
                {preset.name}
              </button>
              <button
                type="button"
                className="preset-chip-del"
                title="Delete preset"
                onClick={() => onDeletePreset(preset.id)}
              >
                <X size={11} />
              </button>
            </div>
          ))}
          {savingPreset ? (
            <form
              onSubmit={handleSaveCurrentPreset}
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <input
                className="input"
                style={{ width: 190, padding: '5px 10px', fontSize: 12.5 }}
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Preset name…"
                autoFocus
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Save
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSavingPreset(false)}
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSavingPreset(true)}
            >
              + Save current filters
            </button>
          )}
        </div>
      )}

      {/* MAIN SEARCH + SORT + FILTER TOGGLE TOOLBAR */}
      <div className="toolbar">
        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="search"
            className="input search-input"
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
            placeholder="Search title, designer, publisher, mechanics, tags, or notes…"
            aria-label="Search games"
          />
          {filters.search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => updateFilter('search', '')}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <button
          type="button"
          className={`btn ${filtersOpen || activeChips.length > 0 ? 'btn-primary' : 'btn-secondary'} btn-sm`}
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <SlidersHorizontal size={14} />
          Filters
          {activeChips.length > 0 && (
            <span className="filter-count-dot">{activeChips.length}</span>
          )}
        </button>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <select
            aria-label="Sort games by"
            className="select"
            style={{ width: 'auto', padding: '7px 11px', fontSize: 13 }}
            value={sortBy}
            onChange={(e) => {
              const next = e.target.value as SortField;
              setSortBy(next);
              setSortDir(next === 'title' ? 'asc' : 'desc');
            }}
          >
            <option value="title">Sort: Title</option>
            <option value="myRating">Sort: Owner Rating</option>
            <option value="communityRating">Sort: Community Rating</option>
            <option value="playCount">Sort: Play Count</option>
            <option value="lastPlayed">Sort: Last Played</option>
            <option value="playtimeMinutes">Sort: Playtime</option>
            <option value="complexity">Sort: Complexity</option>
            <option value="purchaseDate">Sort: Date Acquired</option>
            <option value="pricePaid">Sort: Price</option>
          </select>
          <button
            type="button"
            className="btn btn-secondary btn-icon"
            title={sortDir === 'asc' ? 'Ascending' : 'Descending'}
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
          >
            {sortDir === 'asc' ? (
              <ArrowUpNarrowWide size={16} />
            ) : (
              <ArrowDownWideNarrow size={16} />
            )}
          </button>
        </div>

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

      {/* EXPANDABLE ADVANCED FILTER PANEL */}
      {filtersOpen && (
        <section className="filter-panel">
          <div className="filter-grid">
            {/* Player count ("fits N players") */}
            <div className="field">
              <span className="field-label">Players ("Fits N")</span>
              <div className="pill-selector">
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`pill-option${filters.playerCount === n ? ' selected' : ''}`}
                    onClick={() =>
                      updateFilter('playerCount', filters.playerCount === n ? null : n)
                    }
                  >
                    {n}p
                  </button>
                ))}
              </div>
              {filters.playerCount !== null && (
                <label style={{ fontSize: 12.5, display: 'flex', gap: 6, marginTop: 4 }}>
                  <input
                    type="checkbox"
                    checked={filters.bestAtOnly}
                    onChange={(e) => updateFilter('bestAtOnly', e.target.checked)}
                  />
                  Only games marked “Best at {filters.playerCount}”
                </label>
              )}
            </div>

            {/* Playtime range */}
            <div className="field">
              <span className="field-label">Playtime (minutes)</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  className="input"
                  placeholder="Min"
                  value={filters.minPlaytime ?? ''}
                  onChange={(e) =>
                    updateFilter(
                      'minPlaytime',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                />
                <input
                  type="number"
                  className="input"
                  placeholder="Max"
                  value={filters.maxPlaytime ?? ''}
                  onChange={(e) =>
                    updateFilter(
                      'maxPlaytime',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                />
              </div>
            </div>

            {/* Complexity range */}
            <div className="field">
              <span className="field-label">Complexity (1 – 5)</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={5}
                  className="input"
                  placeholder="Min"
                  value={filters.minComplexity ?? ''}
                  onChange={(e) =>
                    updateFilter(
                      'minComplexity',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                />
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={5}
                  className="input"
                  placeholder="Max"
                  value={filters.maxComplexity ?? ''}
                  onChange={(e) =>
                    updateFilter(
                      'maxComplexity',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                />
              </div>
            </div>

            {/* Max Age & Owner Rating */}
            <div className="field">
              <span className="field-label">Max Age / Owner Rating</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  min={3}
                  max={21}
                  className="input"
                  placeholder="Max age"
                  value={filters.maxAge ?? ''}
                  onChange={(e) =>
                    updateFilter('maxAge', e.target.value ? Number(e.target.value) : null)
                  }
                />
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={10}
                  className="input"
                  placeholder="Owner ≥"
                  value={filters.minRating ?? ''}
                  onChange={(e) =>
                    updateFilter(
                      'minRating',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                />
              </div>
            </div>

            {/* Community Rating Filters */}
            <div className="field">
              <span className="field-label">Community Rating & Count</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={10}
                  className="input"
                  placeholder="Avg ≥"
                  value={filters.minCommunityRating ?? ''}
                  onChange={(e) =>
                    updateFilter(
                      'minCommunityRating',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                />
                <input
                  type="number"
                  min={1}
                  className="input"
                  placeholder="# Ratings ≥"
                  value={filters.minCommunityCount ?? ''}
                  onChange={(e) =>
                    updateFilter(
                      'minCommunityCount',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                />
              </div>
            </div>

            {/* Condition & Location */}
            <div className="field">
              <span className="field-label">Condition & Shelf Location</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  className="select"
                  value={filters.condition}
                  onChange={(e) =>
                    updateFilter('condition', e.target.value as GameCondition | 'all')
                  }
                >
                  <option value="all">Any condition</option>
                  {CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  value={filters.location}
                  onChange={(e) => updateFilter('location', e.target.value)}
                >
                  <option value="all">Any location</option>
                  {facets.locations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Quick Boolean Flags */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={filters.highlyRatedByMembers}
                onChange={(e) => updateFilter('highlyRatedByMembers', e.target.checked)}
              />
              <span>Highly rated by members (≥ 8.0 avg, 2+ ratings)</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={filters.cooperativeOnly}
                onChange={(e) => updateFilter('cooperativeOnly', e.target.checked)}
              />
              <span>Cooperative only</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={filters.includeExpansions}
                onChange={(e) => updateFilter('includeExpansions', e.target.checked)}
              />
              <span>Include expansions</span>
            </label>
          </div>

          {/* Mechanics, Themes, Custom Tags */}
          <div className="filter-facets">
            <div>
              <span className="field-label" style={{ marginBottom: 6 }}>
                Mechanics
              </span>
              <div className="pill-selector">
                {facets.mechanics.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`pill-option${filters.mechanics.includes(m) ? ' selected' : ''}`}
                    onClick={() => toggleArrayFilter('mechanics', m)}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="field-label" style={{ marginBottom: 6 }}>
                Themes
              </span>
              <div className="pill-selector">
                {facets.themes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`pill-option${filters.themes.includes(t) ? ' selected' : ''}`}
                    onClick={() => toggleArrayFilter('themes', t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="field-label" style={{ marginBottom: 6 }}>
                Custom Tags
              </span>
              <div className="pill-selector">
                {facets.customTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={`pill-option${filters.customTags.includes(tag) ? ' selected' : ''}`}
                    onClick={() => toggleArrayFilter('customTags', tag)}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ACTIVE FILTERS BAR */}
      {activeChips.length > 0 && (
        <div className="active-filters-bar">
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
            Active ({visibleGames.length} {visibleGames.length === 1 ? 'match' : 'matches'}):
          </span>
          {activeChips.map((chip) => (
            <span key={chip.key} className="active-filter-chip">
              {chip.label}
              <button type="button" onClick={chip.clear} aria-label={`Remove ${chip.label}`}>
                <X size={12} />
              </button>
            </span>
          ))}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setFilters(DEFAULT_FILTERS)}
          >
            <Trash2 size={12} />
            Clear all filters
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
            {activeChips.length > 0
              ? 'No games match those filters'
              : mode === 'wishlist'
              ? 'Your wishlist is empty'
              : 'Your shelf is empty'}
          </h3>
          <p>
            {activeChips.length > 0
              ? 'Try relaxing one of your player-count, playtime, or rating filters.'
              : mode === 'wishlist'
              ? 'Track games you are eyeing next so you remember them on your next game-store visit.'
              : 'Add your first board game to start building your personal tabletop catalog.'}
          </p>
          {activeChips.length > 0 ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setFilters(DEFAULT_FILTERS)}
            >
              Clear All Filters
            </button>
          ) : (
            canManageLibrary && (
              <button type="button" className="btn btn-primary" onClick={onAddGame}>
                <Plus size={16} />
                Add Your First Game
              </button>
            )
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
              communityAvg={communityStats[game.id]?.avg ?? null}
              communityCount={communityStats[game.id]?.count ?? 0}
              playCount={playStatsByGame.get(game.id)?.count ?? 0}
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
              communityAvg={communityStats[game.id]?.avg ?? null}
              communityCount={communityStats[game.id]?.count ?? 0}
              playCount={playStatsByGame.get(game.id)?.count ?? 0}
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
