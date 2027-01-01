import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Dices,
  Plus,
  RotateCcw,
  Save,
  Shuffle,
  Table2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { Game, PlaySession, Player } from '../types/models';

interface TableToolkitModalProps {
  open: boolean;
  game: Game;
  players: Player[];
  onSavePlayFromScorepad: (play: PlaySession) => void;
  onAddSavedPlayer: (name: string, color: string) => void;
  onClose: () => void;
}

type ToolTab = 'first-player' | 'dice' | 'scorepad';

interface TableSeat {
  id: string;
  name: string;
  color: string;
  savedPlayerId: string | null;
}

const SEAT_COLORS = ['#2D5A43', '#B85D3B', '#3E5C76', '#8C5E8A', '#C87D28', '#2B7A78'];

export function TableToolkitModal({
  open,
  game,
  players,
  onSavePlayFromScorepad,
  onClose,
}: TableToolkitModalProps) {
  const [tab, setTab] = useState<ToolTab>('first-player');

  // Shared table seats (starts with saved players, plus quick guest names)
  const [seats, setSeats] = useState<TableSeat[]>(() =>
    players.length >= 2
      ? players.slice(0, Math.min(4, players.length)).map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          savedPlayerId: p.id,
        }))
      : [
          ...players.map((p) => ({
            id: p.id,
            name: p.name,
            color: p.color,
            savedPlayerId: p.id,
          })),
          { id: 'guest-2', name: 'Player 2', color: '#B85D3B', savedPlayerId: null },
        ]
  );
  const [newSeatName, setNewSeatName] = useState('');

  // Tab 1: First-Player Picker
  const [picking, setPicking] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [turnOrder, setTurnOrder] = useState<TableSeat[]>([]);
  const pickTimerRef = useRef<number | null>(null);

  // Tab 2: Dice & Coin
  const [lastRoll, setLastRoll] = useState<{ label: string; value: string; detail?: string } | null>(
    null
  );
  const [rollHistory, setRollHistory] = useState<string[]>([]);

  // Tab 3: Live Round-by-Round Scorepad
  const [rounds, setRounds] = useState<Record<string, number>[]>([{}]);
  const [savedNotice, setSavedNotice] = useState(false);

  const totals = useMemo(() => {
    const out: Record<string, number> = {};
    for (const s of seats) {
      out[s.id] = rounds.reduce((sum, r) => sum + (Number(r[s.id]) || 0), 0);
    }
    return out;
  }, [seats, rounds]);

  const maxScore = useMemo(() => {
    const vals = seats.map((s) => totals[s.id] ?? 0);
    return vals.length > 0 ? Math.max(...vals) : 0;
  }, [seats, totals]);

  if (!open) return null;

  const addSeat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSeatName.trim();
    if (!trimmed) return;
    const saved = players.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
    setSeats((prev) => [
      ...prev,
      {
        id: saved ? `${saved.id}-${Date.now()}` : `seat-${Date.now()}`,
        name: trimmed,
        color: saved?.color ?? SEAT_COLORS[prev.length % SEAT_COLORS.length],
        savedPlayerId: saved?.id ?? null,
      },
    ]);
    setNewSeatName('');
  };

  const toggleSavedPlayerSeat = (p: Player) => {
    setSeats((prev) => {
      if (prev.some((s) => s.savedPlayerId === p.id)) {
        return prev.length > 1 ? prev.filter((s) => s.savedPlayerId !== p.id) : prev;
      }
      return [...prev, { id: p.id, name: p.name, color: p.color, savedPlayerId: p.id }];
    });
  };

  const removeSeat = (id: string) => {
    if (seats.length <= 1) return;
    setSeats((prev) => prev.filter((s) => s.id !== id));
  };

  const handlePickFirstPlayer = () => {
    if (seats.length === 0 || picking) return;
    setPicking(true);
    setTurnOrder([]);
    let step = 0;
    const totalSteps = 14;
    if (pickTimerRef.current) window.clearInterval(pickTimerRef.current);
    pickTimerRef.current = window.setInterval(() => {
      const idx = step % seats.length;
      setHighlightedId(seats[idx].id);
      step += 1;
      if (step >= totalSteps) {
        if (pickTimerRef.current) window.clearInterval(pickTimerRef.current);
        const shuffled = [...seats].sort(() => Math.random() - 0.5);
        setHighlightedId(shuffled[0].id);
        setTurnOrder(shuffled);
        setPicking(false);
      }
    }, 65);
  };

  const rollDie = (sides: number, count = 1) => {
    const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
    const total = rolls.reduce((a, b) => a + b, 0);
    const label = count > 1 ? `${count}d${sides}` : `d${sides}`;
    const detail = count > 1 ? rolls.join(' + ') : undefined;
    setLastRoll({ label, value: String(total), detail });
    setRollHistory((prev) => [`${label} → ${total}${detail ? ` (${detail})` : ''}`, ...prev].slice(0, 8));
  };

  const flipCoin = () => {
    const res = Math.random() < 0.5 ? 'Heads' : 'Tails';
    setLastRoll({ label: 'Coin Flip', value: res });
    setRollHistory((prev) => [`Coin → ${res}`, ...prev].slice(0, 8));
  };

  const bumpRoundScore = (roundIdx: number, seatId: string, delta: number) => {
    setSavedNotice(false);
    setRounds((prev) =>
      prev.map((row, idx) =>
        idx === roundIdx ? { ...row, [seatId]: (Number(row[seatId]) || 0) + delta } : row
      )
    );
  };

  const setRoundScore = (roundIdx: number, seatId: string, val: string) => {
    setSavedNotice(false);
    const n = val === '' || val === '-' ? 0 : Number(val);
    if (!Number.isFinite(n)) return;
    setRounds((prev) =>
      prev.map((row, idx) => (idx === roundIdx ? { ...row, [seatId]: n } : row))
    );
  };

  const handleSaveToPlays = () => {
    const now = new Date().toISOString();
    const ranked = [...seats].sort((a, b) => (totals[b.id] ?? 0) - (totals[a.id] ?? 0));
    const topVal = totals[ranked[0]?.id ?? ''] ?? 0;

    // Match saved player IDs or fall back cleanly to Emmett + notes for guests
    const participantRows = ranked.map((seat, idx) => ({
      playerId: seat.savedPlayerId ?? players[0]?.id ?? 'player-emmett',
      score: totals[seat.id] ?? 0,
      placement: idx + 1,
      isWinner: !game.isCooperative && (totals[seat.id] ?? 0) === topVal && topVal > 0,
    }));

    // Deduplicate playerIds if multiple guest seats fell back to self
    const seen = new Set<string>();
    const deduped = participantRows.filter((p) => {
      if (seen.has(p.playerId)) return false;
      seen.add(p.playerId);
      return true;
    });

    const summaryLine = ranked
      .map((s) => `${s.name}: ${totals[s.id] ?? 0}`)
      .join(', ');

    const session: PlaySession = {
      id: `play-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      gameId: game.id,
      date: now.slice(0, 10),
      isPlanned: false,
      location: 'Game Table',
      durationMinutes: game.playtimeMinutes,
      players: deduped,
      isCooperativePlay: game.isCooperative,
      coopWon: game.isCooperative ? true : null,
      taughtByPlayerId: null,
      isFirstPlay: false,
      isExpansionSetup: false,
      expansionIds: [],
      houseRules: '',
      moodNotes: `Scorepad (${rounds.length} ${rounds.length === 1 ? 'round' : 'rounds'}): ${summaryLine}`,
      photoIds: [],
      createdAt: now,
      updatedAt: now,
    };

    onSavePlayFromScorepad(session);
    setSavedNotice(true);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 660 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark" style={{ width: 34, height: 34 }}>
              <Dices size={17} />
            </div>
            <div>
              <h2 style={{ fontSize: 19, margin: 0 }}>Table Toolkit — {game.title}</h2>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                First-player picker, dice/coin roller &amp; live round scorepad
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab${tab === 'first-player' ? ' active' : ''}`}
            onClick={() => setTab('first-player')}
          >
            <Users size={14} /> First Player
          </button>
          <button
            type="button"
            className={`modal-tab${tab === 'dice' ? ' active' : ''}`}
            onClick={() => setTab('dice')}
          >
            <Dices size={14} /> Dice &amp; Coin
          </button>
          <button
            type="button"
            className={`modal-tab${tab === 'scorepad' ? ' active' : ''}`}
            onClick={() => setTab('scorepad')}
          >
            <Table2 size={14} /> Live Scorepad
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* SHARED PLAYER ROSTER FOR FIRST-PLAYER & SCOREPAD */}
          {tab !== 'dice' && (
            <div
              style={{
                padding: 12,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Players at the Table ({seats.length})
                </span>
                {players.length > 0 && (
                  <div className="pill-selector">
                    {players.map((p) => {
                      const active = seats.some((s) => s.savedPlayerId === p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={`pill-option${active ? ' selected' : ''}`}
                          onClick={() => toggleSavedPlayerSeat(p)}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <form onSubmit={addSeat} style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  style={{ padding: '7px 10px', fontSize: 13.5 }}
                  value={newSeatName}
                  onChange={(e) => setNewSeatName(e.target.value)}
                  placeholder="Add player name (e.g. Jordan)…"
                />
                <button type="submit" className="btn btn-secondary btn-sm">
                  <Plus size={14} /> Add
                </button>
              </form>
            </div>
          )}

          {/* TAB 1: FIRST-PLAYER PICKER */}
          {tab === 'first-player' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="seat-grid">
                {seats.map((seat) => {
                  const isPicked = highlightedId === seat.id;
                  return (
                    <div
                      key={seat.id}
                      className={`seat-pill-card${isPicked ? ' picked' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span
                          style={{
                            width: 11,
                            height: 11,
                            borderRadius: '50%',
                            background: seat.color,
                            flexShrink: 0,
                          }}
                        />
                        <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {seat.name}
                        </strong>
                        {isPicked && !picking && (
                          <Crown size={14} color="var(--accent-amber)" style={{ flexShrink: 0 }} />
                        )}
                      </div>
                      {seats.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          style={{ padding: 4 }}
                          onClick={() => removeSeat(seat.id)}
                          aria-label={`Remove ${seat.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="btn btn-primary"
                disabled={seats.length < 2 || picking}
                onClick={handlePickFirstPlayer}
              >
                <Shuffle size={15} />
                {picking ? 'Choosing Starting Player…' : 'Pick Starting Player & Turn Order'}
              </button>

              {turnOrder.length > 0 && !picking && (
                <div className="tonight-spotlight" style={{ alignItems: 'center' }}>
                  <Crown size={24} color="var(--accent-amber)" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-amber)', textTransform: 'uppercase' }}>
                      Goes First
                    </div>
                    <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
                      {turnOrder[0].name}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                      Turn order: {turnOrder.map((s, i) => `${i + 1}. ${s.name}`).join(' → ')}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DICE & COIN */}
          {tab === 'dice' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="dice-result-box">
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  {lastRoll ? lastRoll.label : 'Tap any die or coin below'}
                </div>
                <div className="dice-result-value font-mono">
                  {lastRoll ? lastRoll.value : '—'}
                </div>
                {lastRoll?.detail && (
                  <div className="font-mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    ({lastRoll.detail})
                  </div>
                )}
              </div>

              <div className="dice-btn-grid">
                <button type="button" className="btn btn-secondary" onClick={flipCoin}>
                  <Coins size={15} /> Coin
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => rollDie(4)}>
                  d4
                </button>
                <button type="button" className="btn btn-primary" onClick={() => rollDie(6)}>
                  d6
                </button>
                <button type="button" className="btn btn-primary" onClick={() => rollDie(6, 2)}>
                  2d6
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => rollDie(8)}>
                  d8
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => rollDie(10)}>
                  d10
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => rollDie(12)}>
                  d12
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => rollDie(20)}>
                  d20
                </button>
              </div>

              {rollHistory.length > 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>Recent Rolls</div>
                  <div className="tag-row">
                    {rollHistory.map((item, idx) => (
                      <span key={idx} className="tag-pill font-mono">
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: LIVE ROUND-BY-ROUND SCOREPAD */}
          {tab === 'scorepad' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="scorepad-wrap">
                <table className="scorepad-table">
                  <thead>
                    <tr>
                      <th style={{ width: 72 }}>Round</th>
                      {seats.map((seat) => (
                        <th key={seat.id}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                            <span
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: seat.color,
                              }}
                            />
                            <span>{seat.name}</span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rounds.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="font-mono" style={{ fontWeight: 600, color: 'var(--text-muted)' }}>
                          R{rIdx + 1}
                        </td>
                        {seats.map((seat) => (
                          <td key={seat.id}>
                            <div className="scorepad-cell">
                              <button
                                type="button"
                                className="score-step-btn"
                                onClick={() => bumpRoundScore(rIdx, seat.id, -1)}
                                aria-label={`Subtract 1 for ${seat.name}`}
                              >
                                −
                              </button>
                              <input
                                type="number"
                                className="input scorepad-input font-mono"
                                value={row[seat.id] ?? 0}
                                onChange={(e) => setRoundScore(rIdx, seat.id, e.target.value)}
                              />
                              <button
                                type="button"
                                className="score-step-btn"
                                onClick={() => bumpRoundScore(rIdx, seat.id, 1)}
                                aria-label={`Add 1 for ${seat.name}`}
                              >
                                +
                              </button>
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td style={{ fontWeight: 700 }}>Total</td>
                      {seats.map((seat) => {
                        const val = totals[seat.id] ?? 0;
                        const leading = val > 0 && val === maxScore;
                        return (
                          <td
                            key={seat.id}
                            className={`font-mono${leading ? ' scorepad-leader' : ''}`}
                            style={{ fontWeight: 700, fontSize: 16 }}
                          >
                            {val} {leading ? '★' : ''}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setRounds((prev) => [...prev, {}])}
                  >
                    <Plus size={14} /> Add Round
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setRounds([{}]);
                      setSavedNotice(false);
                    }}
                  >
                    <RotateCcw size={13} /> Clear
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveToPlays}
                >
                  {savedNotice ? <Check size={14} /> : <Save size={14} />}
                  {savedNotice ? 'Saved to Plays!' : 'Save Final Scores to Plays'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
