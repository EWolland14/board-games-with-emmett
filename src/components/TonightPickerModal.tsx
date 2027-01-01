import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Dices,
  Heart,
  Layers,
  Shuffle,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { Game, PlaySession, WantToPlayEntry } from '../types/models';
import { formatPlayerCount, formatPlaytime } from '../utils/validation';
import { getCompletedPlays } from '../utils/stats';
import { CoverArt } from './CoverArt';

interface TonightPickerModalProps {
  open: boolean;
  games: Game[];
  plays: PlaySession[];
  wantToPlay: WantToPlayEntry[];
  thumbs: Record<string, string>;
  onSelectGame: (gameId: string) => void;
  onClose: () => void;
}

type VibeFilter = 'any' | 'light' | 'medium' | 'heavy' | 'coop';

export function TonightPickerModal({
  open,
  games,
  plays,
  wantToPlay,
  thumbs,
  onSelectGame,
  onClose,
}: TonightPickerModalProps) {
  const [playerCount, setPlayerCount] = useState<number | null>(null);
  const [maxMinutes, setMaxMinutes] = useState<number | null>(null);
  const [vibe, setVibe] = useState<VibeFilter>('any');
  const [rolling, setRolling] = useState(false);
  const [pickedGameId, setPickedGameId] = useState<string | null>(null);
  const intervalRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
    };
  }, []);

  useEffect(() => {
    setPickedGameId(null);
  }, [playerCount, maxMinutes, vibe, open]);

  const ownedGames = useMemo(
    () => games.filter((g) => g.status === 'owned' && !g.isExpansion),
    [games]
  );

  const lastPlayedMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of getCompletedPlays(plays)) {
      const prev = map.get(p.gameId);
      if (!prev || p.date > prev) map.set(p.gameId, p.date);
    }
    return map;
  }, [plays]);

  const wantCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of wantToPlay) {
      map.set(w.gameId, (map.get(w.gameId) ?? 0) + 1);
    }
    return map;
  }, [wantToPlay]);

  const candidates = useMemo(() => {
    const todayMs = Date.now();
    return ownedGames
      .filter((g) => {
        if (playerCount !== null && (playerCount < g.minPlayers || playerCount > g.maxPlayers)) {
          return false;
        }
        if (maxMinutes !== null && g.playtimeMinutes > maxMinutes) return false;
        if (vibe === 'coop' && !g.isCooperative) return false;
        if (vibe === 'light' && (g.complexity === null || g.complexity > 2.05)) return false;
        if (vibe === 'medium' && (g.complexity === null || g.complexity <= 2.05 || g.complexity > 3.2)) {
          return false;
        }
        if (vibe === 'heavy' && (g.complexity === null || g.complexity <= 3.2)) return false;
        return true;
      })
      .map((g) => {
        let score = 50;
        const reasons: string[] = [];

        if (playerCount !== null && g.bestPlayerCounts.includes(playerCount)) {
          score += 28;
          reasons.push(`Best at ${playerCount}p`);
        }

        const last = lastPlayedMap.get(g.id);
        if (!last) {
          score += 32;
          reasons.push('Unplayed on shelf');
        } else {
          const days = Math.max(0, Math.round((todayMs - new Date(last).getTime()) / 86_400_000));
          if (days >= 45) {
            score += Math.min(30, Math.round(days / 6));
            reasons.push(`Last played ${days}d ago`);
          }
        }

        const wants = wantCountMap.get(g.id) ?? 0;
        if (wants > 0) {
          score += wants * 18;
          reasons.push(`${wants} ${wants === 1 ? 'person wants' : 'people want'} to play`);
        }

        if (reasons.length === 0) {
          reasons.push(
            `${formatPlayerCount(g.minPlayers, g.maxPlayers)}p · ${formatPlaytime(g.playtimeMinutes)}`
          );
        }

        return { game: g, score, reasons, wants };
      })
      .sort((a, b) => b.score - a.score || a.game.title.localeCompare(b.game.title));
  }, [ownedGames, playerCount, maxMinutes, vibe, lastPlayedMap, wantCountMap]);

  if (!open) return null;

  const pickedEntry = pickedGameId
    ? candidates.find((c) => c.game.id === pickedGameId) ?? null
    : null;

  const handleRollRandom = () => {
    if (candidates.length === 0 || rolling) return;
    if (candidates.length === 1) {
      setPickedGameId(candidates[0].game.id);
      return;
    }

    setRolling(true);
    let ticks = 0;
    const maxTicks = 12;
    intervalRef.current = window.setInterval(() => {
      const idx = Math.floor(Math.random() * candidates.length);
      setPickedGameId(candidates[idx].game.id);
      ticks += 1;
      if (ticks >= maxTicks) {
        if (intervalRef.current) window.clearInterval(intervalRef.current);
        // Weighted pick favoring top-scored candidates while keeping genuine surprise
        const totalWeight = candidates.reduce((sum, c) => sum + Math.max(10, c.score), 0);
        let r = Math.random() * totalWeight;
        let chosen = candidates[0];
        for (const c of candidates) {
          r -= Math.max(10, c.score);
          if (r <= 0) {
            chosen = c;
            break;
          }
        }
        setPickedGameId(chosen.game.id);
        setRolling(false);
      }
    }, 65);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark" style={{ width: 34, height: 34 }}>
              <Sparkles size={17} />
            </div>
            <div>
              <h2 style={{ fontSize: 20, margin: 0 }}>Pick a Game for Tonight</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Weighted toward unplayed games, best player counts, and group “Want to Play” picks.
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* QUICK CRITERIA */}
          <div className="form-grid-3">
            <div className="field">
              <label className="field-label">
                <span>
                  <Users size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                  Players Tonight
                </span>
              </label>
              <select
                className="select"
                value={playerCount ?? ''}
                onChange={(e) => setPlayerCount(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Any count</option>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'player' : 'players'}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label">
                <span>
                  <Clock size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                  Time Available
                </span>
              </label>
              <select
                className="select"
                value={maxMinutes ?? ''}
                onChange={(e) => setMaxMinutes(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Any length</option>
                <option value="30">Quick (≤ 30m)</option>
                <option value="45">Short (≤ 45m)</option>
                <option value="60">Standard (≤ 1h)</option>
                <option value="120">Deep (≤ 2h)</option>
              </select>
            </div>

            <div className="field">
              <label className="field-label">
                <span>
                  <Layers size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                  Vibe / Weight
                </span>
              </label>
              <select
                className="select"
                value={vibe}
                onChange={(e) => setVibe(e.target.value as VibeFilter)}
              >
                <option value="any">Any vibe</option>
                <option value="light">Light (≤ 2.0)</option>
                <option value="medium">Medium (2.1–3.2)</option>
                <option value="heavy">Heavy (3.2+)</option>
                <option value="coop">Co-op only</option>
              </select>
            </div>
          </div>

          {/* RANDOM ROLL BAR */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-inset)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              <strong>{candidates.length}</strong>{' '}
              {candidates.length === 1 ? 'game matches' : 'games match'} your table tonight
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={candidates.length === 0 || rolling}
              onClick={handleRollRandom}
            >
              <Shuffle size={14} />
              {rolling ? 'Rolling the Dice…' : pickedEntry ? 'Roll Again' : 'Pick Random Game'}
            </button>
          </div>

          {/* RANDOMLY DEALT WINNER SPOTLIGHT */}
          {pickedEntry && (
            <div className={`tonight-spotlight${rolling ? ' is-rolling' : ''}`}>
              <div className="tonight-spotlight-thumb">
                <CoverArt
                  game={pickedEntry.game}
                  variant="thumb"
                  thumbSrc={thumbs[pickedEntry.game.id]}
                  compact
                />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--accent-amber)',
                  }}
                >
                  {rolling ? 'Shuffling Shelf…' : 'Tonight’s Pick'}
                </div>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.15 }}>
                  {pickedEntry.game.title}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {pickedEntry.reasons.join(' · ')}
                </div>
                {!rolling && (
                  <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        onClose();
                        onSelectGame(pickedEntry.game.id);
                      }}
                    >
                      Open Game &amp; Rules
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TOP 3 RECOMMENDATIONS */}
          {candidates.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--text-muted)' }}>
              <Dices size={28} style={{ opacity: 0.6, marginBottom: 8 }} />
              <div style={{ fontWeight: 600 }}>No games match that exact combo.</div>
              <div style={{ fontSize: 13 }}>Try loosening the time or complexity filter!</div>
            </div>
          ) : (
            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: 'var(--text-muted)',
                  marginBottom: 8,
                }}
              >
                Top Recommendations
              </div>
              <div className="tonight-grid">
                {candidates.slice(0, 3).map(({ game, reasons, wants }) => (
                  <div
                    key={game.id}
                    className="tonight-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onClose();
                      onSelectGame(game.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onClose();
                        onSelectGame(game.id);
                      }
                    }}
                  >
                    <div className="font-display" style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.2 }}>
                      {game.title}
                    </div>
                    <div
                      className="font-mono"
                      style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}
                    >
                      {formatPlayerCount(game.minPlayers, game.maxPlayers)}p ·{' '}
                      {formatPlaytime(game.playtimeMinutes)}
                      {game.complexity !== null ? ` · ${game.complexity.toFixed(1)}/5` : ''}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 8 }}>
                      {reasons.join(' · ')}
                    </div>
                    {wants > 0 && (
                      <div style={{ marginTop: 6 }}>
                        <span className="tag-pill amber">
                          <Heart size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                          {wants} want to play
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
