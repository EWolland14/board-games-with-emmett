import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Vote,
  X,
} from 'lucide-react';
import type { Game, GameNightPoll, UserProfile } from '../types/models';
import { formatPlayerCount, formatPlaytime } from '../utils/validation';

interface LoungePollSectionProps {
  polls: GameNightPoll[];
  games: Game[];
  users: UserProfile[];
  currentUser: UserProfile | null;
  isOwner: boolean;
  onCreatePoll: (payload: { title: string; note: string; gameIds: string[] }) => void;
  onVotePoll: (pollId: string, gameId: string) => void;
  onToggleClosePoll: (pollId: string) => void;
  onDeletePoll: (pollId: string) => void;
  onSelectGame: (gameId: string) => void;
  onRequireAuth: () => void;
}

export function LoungePollSection({
  polls,
  games,
  users,
  currentUser,
  isOwner,
  onCreatePoll,
  onVotePoll,
  onToggleClosePoll,
  onDeletePoll,
  onSelectGame,
  onRequireAuth,
}: LoungePollSectionProps) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('Friday Game Night');
  const [note, setNote] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const ownedGames = useMemo(
    () =>
      games
        .filter((g) => g.status === 'owned' && !g.isExpansion)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [games]
  );

  const gameMap = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const toggleGame = (gid: string) => {
    setError(null);
    setSelectedIds((prev) => {
      if (prev.includes(gid)) return prev.filter((id) => id !== gid);
      if (prev.length >= 6) {
        setError('Pick up to 6 games per poll.');
        return prev;
      }
      return [...prev, gid];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!title.trim()) {
      setError('Give the poll a short title.');
      return;
    }
    if (selectedIds.length < 2) {
      setError('Select at least 2 games from the shelf to vote on.');
      return;
    }
    onCreatePoll({ title: title.trim(), note: note.trim(), gameIds: selectedIds });
    setTitle('Game Night Vote');
    setNote('');
    setSelectedIds([]);
    setCreating(false);
  };

  return (
    <section className="panel" style={{ marginBottom: 20 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: polls.length > 0 || creating ? 14 : 0,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h2 className="panel-title" style={{ margin: 0 }}>
            <Vote size={17} color="var(--accent-primary)" />
            Game Night Polls ({polls.length})
          </h2>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Vote on what hits the table next so game night starts fast.
          </p>
        </div>

        <button
          type="button"
          className={`btn btn-sm ${creating ? 'btn-ghost' : 'btn-primary'}`}
          onClick={() => {
            if (!currentUser) {
              onRequireAuth();
              return;
            }
            setCreating((v) => !v);
            setError(null);
          }}
        >
          {creating ? <X size={14} /> : <Plus size={14} />}
          {creating ? 'Cancel' : 'New Poll'}
        </button>
      </div>

      {/* NEW POLL COMPOSER */}
      {creating && (
        <form
          onSubmit={handleSubmit}
          style={{
            padding: 14,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-strong)',
            marginBottom: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label className="field-label">Poll Title *</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Friday Night Main Game"
                maxLength={120}
                required
              />
            </div>
            <div className="field">
              <label className="field-label">Note / Time (optional)</label>
              <input
                className="input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Starting at 7pm — 4 players"
                maxLength={160}
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">
              Choose 2–6 Games to Vote On ({selectedIds.length} selected)
            </span>
            <div className="pill-selector">
              {ownedGames.map((g) => {
                const active = selectedIds.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={`pill-option${active ? ' selected' : ''}`}
                    onClick={() => toggleGame(g.id)}
                  >
                    {g.title}
                  </button>
                );
              })}
            </div>
          </div>

          {error && <div className="field-error">{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setCreating(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              <Check size={14} /> Post Poll
            </button>
          </div>
        </form>
      )}

      {/* ACTIVE & CLOSED POLLS */}
      {polls.length === 0 && !creating ? (
        <div
          style={{
            marginTop: 12,
            padding: '16px 14px',
            borderRadius: 'var(--radius-md)',
            border: '1px dashed var(--border-strong)',
            color: 'var(--text-muted)',
            fontSize: 13.5,
            textAlign: 'center',
          }}
        >
          No polls open yet. Start a poll so everyone can vote on the next game!
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {polls.map((poll) => {
            const entries = Object.entries(poll.votes || {});
            const totalVotes = entries.length;
            const myVote = currentUser ? poll.votes?.[currentUser.id] : undefined;
            const canManage =
              isOwner || (currentUser !== null && poll.createdByUserId === currentUser.id);

            // Find leading vote count
            const counts = new Map<string, string[]>();
            for (const gid of poll.gameIds) counts.set(gid, []);
            for (const [uid, gid] of entries) {
              const arr = counts.get(gid);
              if (arr) arr.push(uid);
            }
            const maxVotes = Math.max(0, ...Array.from(counts.values()).map((a) => a.length));

            return (
              <div key={poll.id} className="poll-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 10,
                    marginBottom: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong className="font-display" style={{ fontSize: 19 }}>
                        {poll.title}
                      </strong>
                      <span className={`tag-pill ${poll.closed ? 'danger' : 'accent'}`}>
                        {poll.closed ? 'Closed' : 'Open'}
                      </span>
                      <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      Started by {poll.createdByName}
                      {poll.note ? ` · ${poll.note}` : ''}
                    </div>
                  </div>

                  {canManage && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onToggleClosePoll(poll.id)}
                        title={poll.closed ? 'Reopen poll' : 'Close voting'}
                      >
                        {poll.closed ? <Unlock size={13} /> : <Lock size={13} />}
                        {poll.closed ? 'Reopen' : 'Close'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => onDeletePoll(poll.id)}
                        aria-label="Delete poll"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {poll.gameIds.map((gid) => {
                    const game = gameMap.get(gid);
                    const voterIds = counts.get(gid) ?? [];
                    const pct = totalVotes > 0 ? Math.round((voterIds.length / totalVotes) * 100) : 0;
                    const isMine = myVote === gid;
                    const isLeader = maxVotes > 0 && voterIds.length === maxVotes;
                    const voterNames = voterIds
                      .map((uid) => {
                        const u = userMap.get(uid);
                        return u ? `@${u.username}` : 'member';
                      })
                      .join(', ');

                    return (
                      <div
                        key={gid}
                        className={`poll-option-row${isMine ? ' voted' : ''}${
                          isLeader && totalVotes > 0 ? ' leader' : ''
                        }`}
                      >
                        <div className="poll-option-fill" style={{ width: `${pct}%` }} />
                        <div className="poll-option-content">
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="link-btn"
                                style={{ fontWeight: 700, fontSize: 14 }}
                                onClick={() => game && onSelectGame(game.id)}
                              >
                                {game?.title ?? gid}
                              </button>
                              {game && (
                                <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                  {formatPlayerCount(game.minPlayers, game.maxPlayers)}p ·{' '}
                                  {formatPlaytime(game.playtimeMinutes)}
                                </span>
                              )}
                            </div>
                            {voterNames && (
                              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                                {voterNames}
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                            <span className="font-mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                              {voterIds.length} ({pct}%)
                            </span>
                            {!poll.closed && (
                              <button
                                type="button"
                                className={`btn btn-sm ${isMine ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => {
                                  if (!currentUser) {
                                    onRequireAuth();
                                    return;
                                  }
                                  onVotePoll(poll.id, gid);
                                }}
                              >
                                {isMine ? (
                                  <>
                                    <CheckCircle2 size={13} /> Voted
                                  </>
                                ) : (
                                  'Vote'
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
