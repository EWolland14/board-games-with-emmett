import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type { Game, PlayParticipant, PlaySession, Player } from '../types/models';
import { savePlayPhotoBlob } from '../storage/imageStore';

interface LogPlayViewProps {
  games: Game[];
  players: Player[];
  plays: PlaySession[];
  playPhotos: Record<string, string>;
  lastUsedPlayerIds: string[];
  preselectedGameId?: string | null;
  onSavePlay: (play: PlaySession, newPhotos?: Record<string, string>) => void;
  onDeletePlay: (play: PlaySession) => void;
  onSelectGame: (gameId: string) => void;
}

export function LogPlayView({
  games,
  players,
  plays,
  playPhotos,
  lastUsedPlayerIds,
  preselectedGameId,
  onSavePlay,
  onDeletePlay,
  onSelectGame,
}: LogPlayViewProps) {
  const playableGames = useMemo(
    () =>
      games
        .filter((g) => !g.isExpansion && g.status !== 'wishlist')
        .sort((a, b) => a.title.localeCompare(b.title)),
    [games]
  );

  const [gameId, setGameId] = useState(
    preselectedGameId || playableGames[0]?.id || ''
  );
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isPlanned, setIsPlanned] = useState(false);
  const [location, setLocation] = useState('Dining Table');
  const [durationMinutes, setDurationMinutes] = useState<string>('45');
  const [isCooperativePlay, setIsCooperativePlay] = useState(false);
  const [coopWon, setCoopWon] = useState(true);
  const [taughtByPlayerId, setTaughtByPlayerId] = useState<string>('');
  const [isFirstPlay, setIsFirstPlay] = useState(false);
  const [isExpansionSetup, setIsExpansionSetup] = useState(false);
  const [expansionIds, setExpansionIds] = useState<string[]>([]);
  const [houseRules, setHouseRules] = useState('');
  const [moodNotes, setMoodNotes] = useState('');
  const [uploadedPhotos, setUploadedPhotos] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  // Pre-fill last-used players
  const [participants, setParticipants] = useState<PlayParticipant[]>(() => {
    const initialIds =
      lastUsedPlayerIds.length > 0
        ? lastUsedPlayerIds.filter((id) => players.some((p) => p.id === id))
        : players.slice(0, 2).map((p) => p.id);
    return initialIds.map((id) => ({
      playerId: id,
      score: null,
      placement: null,
      isWinner: false,
    }));
  });

  // Built-in live game timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (preselectedGameId) setGameId(preselectedGameId);
  }, [preselectedGameId]);

  const selectedGame = useMemo(
    () => games.find((g) => g.id === gameId) ?? null,
    [games, gameId]
  );

  // Auto-sync co-op flag & typical playtime when switching game
  useEffect(() => {
    if (!selectedGame) return;
    setIsCooperativePlay(selectedGame.isCooperative);
    setDurationMinutes(String(selectedGame.playtimeMinutes));
    setExpansionIds([]);
    setIsExpansionSetup(false);
  }, [selectedGame?.id]);

  const linkedExpansions = useMemo(
    () => games.filter((g) => g.isExpansion && g.baseGameId === gameId),
    [games, gameId]
  );

  const togglePlayer = (playerId: string) => {
    setParticipants((prev) => {
      if (prev.some((p) => p.playerId === playerId)) {
        return prev.filter((p) => p.playerId !== playerId);
      }
      return [
        ...prev,
        { playerId, score: null, placement: null, isWinner: false },
      ];
    });
  };

  const updateParticipant = (
    playerId: string,
    patch: Partial<PlayParticipant>
  ) => {
    setParticipants((prev) =>
      prev.map((p) => (p.playerId === playerId ? { ...p, ...patch } : p))
    );
  };

  const applyTimerToDuration = () => {
    const mins = Math.max(1, Math.round(elapsedSec / 60));
    setDurationMinutes(String(mins));
    setTimerRunning(false);
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const saved = await savePlayPhotoBlob(file);
    setUploadedPhotos((prev) => ({ ...prev, [saved.id]: saved.dataUrl }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!gameId) {
      setError('Please select a game.');
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    if (!isPlanned && date > todayIso) {
      setError('Play date cannot be in the future unless marked as a planned play.');
      return;
    }

    if (participants.length === 0) {
      setError('Select at least one player for this session.');
      return;
    }

    const parsedDuration = durationMinutes.trim() ? Number(durationMinutes) : null;
    if (parsedDuration !== null && (!Number.isFinite(parsedDuration) || parsedDuration < 1)) {
      setError('Duration must be at least 1 minute.');
      return;
    }

    const now = new Date().toISOString();
    const finalParticipants = participants.map((p) => ({
      ...p,
      isWinner: isCooperativePlay ? coopWon : p.isWinner,
    }));

    const session: PlaySession = {
      id: `play-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      gameId,
      date,
      isPlanned,
      location: location.trim() || 'Home',
      durationMinutes: parsedDuration ? Math.round(parsedDuration) : null,
      players: finalParticipants,
      isCooperativePlay,
      coopWon: isCooperativePlay ? coopWon : null,
      taughtByPlayerId: taughtByPlayerId || null,
      isFirstPlay,
      isExpansionSetup: isExpansionSetup || expansionIds.length > 0,
      expansionIds,
      houseRules: houseRules.trim(),
      moodNotes: moodNotes.trim(),
      photoIds: Object.keys(uploadedPhotos),
      createdAt: now,
      updatedAt: now,
    };

    onSavePlay(session, uploadedPhotos);

    // Reset session-specific fields while keeping last-used players pre-filled
    setHouseRules('');
    setMoodNotes('');
    setIsFirstPlay(false);
    setExpansionIds([]);
    setIsExpansionSetup(false);
    setUploadedPhotos({});
    setElapsedSec(0);
    setTimerRunning(false);
    setParticipants((prev) =>
      prev.map((p) => ({ ...p, score: null, placement: null, isWinner: false }))
    );
  };

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
  };

  const recentPlays = useMemo(
    () => [...plays].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12),
    [plays]
  );

  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );
  const gameMap = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Log a Play</h1>
          <p className="page-subtitle">
            Quickly record scores, winners, co-op outcomes, expansions, and session memories.
            Your last-used players are pre-filled automatically.
          </p>
        </div>

        {/* LIVE SESSION TIMER WIDGET */}
        <div className="timer-box">
          <Clock size={16} color="var(--accent-primary)" />
          <span className="font-mono" style={{ fontSize: 16, fontWeight: 600 }}>
            {formatTimer(elapsedSec)}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setTimerRunning((r) => !r)}
          >
            {timerRunning ? <Pause size={13} /> : <Play size={13} />}
            {timerRunning ? 'Pause' : 'Start'}
          </button>
          {elapsedSec > 0 && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={applyTimerToDuration}
              >
                Use
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => {
                  setTimerRunning(false);
                  setElapsedSec(0);
                }}
                aria-label="Reset timer"
              >
                <RotateCcw size={14} />
              </button>
            </>
          )}
        </div>
      </header>

      <div className="detail-grid">
        {/* LOG FORM */}
        <form className="panel" onSubmit={handleSubmit}>
          <h2 className="panel-title">New Play Session</h2>

          <div className="form-grid">
            <div className="field full">
              <label className="field-label" htmlFor="play-game">
                Game *
              </label>
              <select
                id="play-game"
                className="select"
                value={gameId}
                onChange={(e) => setGameId(e.target.value)}
              >
                {playableGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({g.minPlayers}–{g.maxPlayers}p · {g.playtimeMinutes}m)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="play-date">
                Date *
              </label>
              <input
                id="play-date"
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="play-duration">
                Duration (minutes)
              </label>
              <input
                id="play-duration"
                type="number"
                min={1}
                className="input"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="play-location">
                Location
              </label>
              <input
                id="play-location"
                className="input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Dining Table, Brewery, Cabin..."
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="play-teacher">
                Who Taught the Game?
              </label>
              <select
                id="play-teacher"
                className="select"
                value={taughtByPlayerId}
                onChange={(e) => setTaughtByPlayerId(e.target.value)}
              >
                <option value="">— Nobody needed a teach —</option>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field full" style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isCooperativePlay}
                  onChange={(e) => setIsCooperativePlay(e.target.checked)}
                />
                <span>Cooperative play</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isFirstPlay}
                  onChange={(e) => setIsFirstPlay(e.target.checked)}
                />
                <span>First play</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isPlanned}
                  onChange={(e) => setIsPlanned(e.target.checked)}
                />
                <span>Planned future play</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isExpansionSetup}
                  onChange={(e) => setIsExpansionSetup(e.target.checked)}
                />
                <span>Expansion setup</span>
              </label>
            </div>

            {/* Linked Expansions Picker */}
            {linkedExpansions.length > 0 && (
              <div className="field full">
                <span className="field-label">Expansions Used</span>
                <div className="pill-selector">
                  {linkedExpansions.map((exp) => {
                    const active = expansionIds.includes(exp.id);
                    return (
                      <button
                        key={exp.id}
                        type="button"
                        className={`pill-option${active ? ' selected' : ''}`}
                        onClick={() => {
                          setExpansionIds((prev) =>
                            active
                              ? prev.filter((id) => id !== exp.id)
                              : [...prev, exp.id]
                          );
                          if (!active) setIsExpansionSetup(true);
                        }}
                      >
                        {exp.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Co-op Outcome */}
            {isCooperativePlay && (
              <div className="field full">
                <span className="field-label">Team Result</span>
                <div className="segmented" style={{ width: 'fit-content' }}>
                  <button
                    type="button"
                    className={`segmented-btn${coopWon ? ' active' : ''}`}
                    onClick={() => setCoopWon(true)}
                  >
                    <Trophy size={13} /> Team Won
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn${!coopWon ? ' active' : ''}`}
                    onClick={() => setCoopWon(false)}
                  >
                    Board Won (Loss)
                  </button>
                </div>
              </div>
            )}

            {/* Players & Scores */}
            <div className="field full">
              <span className="field-label">
                Players ({participants.length})
                <span className="field-hint">tap names to toggle</span>
              </span>
              <div className="pill-selector" style={{ marginBottom: 10 }}>
                {players.map((p) => {
                  const active = participants.some((x) => x.playerId === p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`pill-option${active ? ' selected' : ''}`}
                      onClick={() => togglePlayer(p.id)}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>

              {participants.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {participants.map((part) => {
                    const p = playerMap.get(part.playerId);
                    if (!p) return null;
                    return (
                      <div key={part.playerId} className="play-player-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 100 }}>
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: '50%',
                              background: p.color,
                            }}
                          />
                          <strong>{p.name}</strong>
                        </div>
                        <input
                          type="number"
                          className="input"
                          style={{ width: 95, padding: '6px 9px' }}
                          placeholder="Score"
                          value={part.score ?? ''}
                          onChange={(e) =>
                            updateParticipant(part.playerId, {
                              score: e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                        />
                        {!isCooperativePlay && (
                          <>
                            <input
                              type="number"
                              min={1}
                              className="input"
                              style={{ width: 78, padding: '6px 9px' }}
                              placeholder="Place"
                              value={part.placement ?? ''}
                              onChange={(e) =>
                                updateParticipant(part.playerId, {
                                  placement:
                                    e.target.value === ''
                                      ? null
                                      : Math.max(1, Math.trunc(Number(e.target.value))),
                                })
                              }
                            />
                            <button
                              type="button"
                              className={`btn btn-sm ${
                                part.isWinner ? 'btn-primary' : 'btn-secondary'
                              }`}
                              onClick={() =>
                                updateParticipant(part.playerId, {
                                  isWinner: !part.isWinner,
                                  placement: !part.isWinner ? 1 : part.placement,
                                })
                              }
                            >
                              <Trophy size={13} />
                              {part.isWinner ? 'Winner' : 'Win?'}
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="field full">
              <label className="field-label" htmlFor="play-house-rules">
                House Rules / Scenario Used
              </label>
              <input
                id="play-house-rules"
                className="input"
                value={houseRules}
                onChange={(e) => setHouseRules(e.target.value)}
                placeholder="e.g. Draft starting hand, Adversary Level 2..."
              />
            </div>

            <div className="field full">
              <label className="field-label" htmlFor="play-notes">
                Mood & Session Notes
              </label>
              <textarea
                id="play-notes"
                className="textarea"
                rows={2}
                value={moodNotes}
                onChange={(e) => setMoodNotes(e.target.value)}
                placeholder="Memorable moments, clutch turns, table vibe..."
              />
            </div>

            {/* Optional Session Photos */}
            <div className="field full">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => photoInputRef.current?.click()}
                >
                  <Camera size={14} />
                  Attach Table Photo (Optional)
                </button>
                {Object.entries(uploadedPhotos).map(([id, src]) => (
                  <img
                    key={id}
                    src={src}
                    alt="Session attachment"
                    style={{ width: 48, height: 48, borderRadius: 6, objectFit: 'cover' }}
                  />
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="field-error" style={{ marginTop: 12 }}>
              {error}
            </div>
          )}

          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary">
              <Check size={16} />
              Save Play Session
            </button>
          </div>
        </form>

        {/* RECENT PLAYS FEED */}
        <section className="panel">
          <h2 className="panel-title">
            <Calendar size={17} color="var(--accent-primary)" />
            Recent Play Log ({plays.length} total)
          </h2>
          {recentPlays.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>
              No plays logged yet. Record your first game session on the left!
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentPlays.map((p) => {
                const g = gameMap.get(p.gameId);
                const winners = p.players
                  .filter((x) => x.isWinner)
                  .map((x) => playerMap.get(x.playerId)?.name)
                  .filter(Boolean);
                return (
                  <div key={p.id} className="play-log-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 8,
                      }}
                    >
                      <div>
                        <button
                          type="button"
                          className="link-btn font-display"
                          style={{ fontSize: 15.5, fontWeight: 600 }}
                          onClick={() => g && onSelectGame(g.id)}
                        >
                          {g?.title ?? 'Unknown Game'}
                        </button>
                        <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {p.date} · {p.durationMinutes ?? '?'}m · {p.location}
                          {p.isPlanned && ' · PLANNED'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => onDeletePlay(p)}
                        aria-label="Delete play"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="tag-row" style={{ marginTop: 6 }}>
                      {p.isCooperativePlay ? (
                        <span className={`tag-pill ${p.coopWon ? 'accent' : 'danger'}`}>
                          Co-op: {p.coopWon ? 'Victory' : 'Defeat'}
                        </span>
                      ) : winners.length > 0 ? (
                        <span className="tag-pill amber">
                          <Trophy size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                          {winners.join(', ')}
                        </span>
                      ) : null}
                      <span className="tag-pill">
                        <Users size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                        {p.players
                          .map((x) => {
                            const nm = playerMap.get(x.playerId)?.name ?? '?';
                            return x.score !== null ? `${nm} (${x.score})` : nm;
                          })
                          .join(', ')}
                      </span>
                    </div>

                    {p.moodNotes && (
                      <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                        {p.moodNotes}
                      </p>
                    )}

                    {p.photoIds.length > 0 && (
                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                        {p.photoIds.map((pid) =>
                          playPhotos[pid] ? (
                            <img
                              key={pid}
                              src={playPhotos[pid]}
                              alt="Table snapshot"
                              style={{ width: 64, height: 48, borderRadius: 6, objectFit: 'cover' }}
                            />
                          ) : null
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
