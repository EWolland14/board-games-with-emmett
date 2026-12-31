import { useMemo, useState } from 'react';
import { Check, Star, Trash2, Users } from 'lucide-react';
import type { CommunityRating, Game, UserBlock, UserProfile } from '../types/models';

interface CommunityRatingsSectionProps {
  game: Game;
  ratings: CommunityRating[];
  users: UserProfile[];
  blocks: UserBlock[];
  currentUser: UserProfile | null;
  onSaveRating: (rating: CommunityRating) => void;
  onDeleteRating: (ratingId: string) => void;
  onViewProfile: (userId: string) => void;
  onRequireAuth: () => void;
}

export function CommunityRatingsSection({
  game,
  ratings,
  users,
  blocks,
  currentUser,
  onSaveRating,
  onDeleteRating,
  onViewProfile,
  onRequireAuth,
}: CommunityRatingsSectionProps) {
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const blockedIds = useMemo(() => {
    if (!currentUser) return new Set<string>();
    return new Set(
      blocks.filter((b) => b.blockerId === currentUser.id).map((b) => b.blockedId)
    );
  }, [blocks, currentUser]);

  const gameRatings = useMemo(
    () =>
      ratings
        .filter((r) => r.gameId === game.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [ratings, game.id]
  );

  const visibleRatings = useMemo(
    () => gameRatings.filter((r) => !blockedIds.has(r.userId)),
    [gameRatings, blockedIds]
  );

  const myExisting = useMemo(
    () => (currentUser ? gameRatings.find((r) => r.userId === currentUser.id) ?? null : null),
    [gameRatings, currentUser]
  );

  const [editing, setEditing] = useState(false);
  const [score, setScore] = useState<number>(myExisting?.score ?? 8);
  const [shortReview, setShortReview] = useState<string>(myExisting?.shortReview ?? '');
  const [recommendedPlayers, setRecommendedPlayers] = useState<string>(
    myExisting?.recommendedPlayers ?? ''
  );
  const [playedBefore, setPlayedBefore] = useState<boolean>(myExisting?.playedBefore ?? true);
  const [error, setError] = useState<string | null>(null);

  const avg = useMemo(() => {
    if (gameRatings.length === 0) return null;
    return gameRatings.reduce((sum, r) => sum + r.score, 0) / gameRatings.length;
  }, [gameRatings]);

  const distribution = useMemo(() => {
    const counts = Array(10).fill(0) as number[];
    for (const r of gameRatings) {
      const idx = Math.min(9, Math.max(0, Math.round(r.score) - 1));
      counts[idx] += 1;
    }
    return counts;
  }, [gameRatings]);
  const maxDist = Math.max(1, ...distribution);

  const canRate = Boolean(currentUser && currentUser.emailVerified && !currentUser.banned);

  const openEditor = () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setScore(myExisting?.score ?? 8);
    setShortReview(myExisting?.shortReview ?? '');
    setRecommendedPlayers(myExisting?.recommendedPlayers ?? '');
    setPlayedBefore(myExisting?.playedBefore ?? true);
    setError(null);
    setEditing(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!currentUser.emailVerified) {
      setError('Please verify your email address before rating games.');
      return;
    }
    if (currentUser.banned) {
      setError('Your account cannot submit ratings while suspended.');
      return;
    }
    if (score < 1 || score > 10) {
      setError('Score must be between 1 and 10.');
      return;
    }
    if (shortReview.trim().length > 1000) {
      setError('Review must be 1,000 characters or fewer.');
      return;
    }

    const now = new Date().toISOString();
    onSaveRating({
      id: `${currentUser.id}_${game.id}`, // Enforces unique (userId + gameId)
      userId: currentUser.id,
      gameId: game.id,
      score: Math.round(score * 2) / 2,
      shortReview: shortReview.trim(),
      recommendedPlayers: recommendedPlayers.trim(),
      playedBefore,
      createdAt: myExisting?.createdAt ?? now,
      updatedAt: now,
    });
    setEditing(false);
  };

  const delta =
    myExisting && avg !== null ? Number((myExisting.score - avg).toFixed(1)) : null;

  return (
    <section className="panel">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          marginBottom: 14,
          flexWrap: 'wrap',
        }}
      >
        <h2 className="panel-title" style={{ margin: 0 }}>
          <Users size={17} color="var(--accent-primary)" />
          Community Ratings & Reviews
        </h2>

        {canRate ? (
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={openEditor}>
              <Star size={14} />
              {myExisting ? 'Edit My Rating' : 'Rate This Game'}
            </button>
            {myExisting && (
              <button
                type="button"
                className="btn btn-danger-soft btn-sm"
                onClick={() => onDeleteRating(myExisting.id)}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ) : !currentUser ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRequireAuth}>
            Sign in to rate
          </button>
        ) : (
          <span className="tag-pill amber">
            {currentUser.banned ? 'Account suspended' : 'Verify email to rate'}
          </span>
        )}
      </div>

      {/* COMPARISON SUMMARY: OWNER VS COMMUNITY VS YOU */}
      <div className="detail-stats-strip" style={{ marginTop: 0 }}>
        <div className="stat-tile">
          <div className="stat-tile-label">Emmett (Owner)</div>
          <div className="stat-tile-value" style={{ color: 'var(--accent-amber)' }}>
            {game.myRating !== null ? `${game.myRating.toFixed(1)} / 10` : 'Unrated'}
          </div>
          <div className="stat-tile-sub">Shown separately</div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile-label">Community Avg</div>
          <div className="stat-tile-value" style={{ color: 'var(--accent-primary)' }}>
            {avg !== null ? `${avg.toFixed(1)} / 10` : '—'}
          </div>
          <div className="stat-tile-sub">
            {gameRatings.length} member {gameRatings.length === 1 ? 'rating' : 'ratings'}
          </div>
        </div>
        <div className="stat-tile">
          <div className="stat-tile-label">You vs. Community</div>
          <div className="stat-tile-value">
            {myExisting ? `${myExisting.score.toFixed(1)}` : '—'}
          </div>
          <div className="stat-tile-sub">
            {delta !== null
              ? delta === 0
                ? 'Matches community avg'
                : `${delta > 0 ? '+' : ''}${delta} vs community`
              : 'Not rated yet'}
          </div>
        </div>
      </div>

      {/* RATING DISTRIBUTION HISTOGRAM */}
      {gameRatings.length > 0 && (
        <div className="dist-bars" aria-label="Rating score distribution">
          {distribution.map((count, idx) => (
            <div key={idx} className="dist-col" title={`Score ${idx + 1}: ${count}`}>
              <div className="dist-bar-wrap">
                <div
                  className="dist-bar"
                  style={{ height: `${Math.max(count > 0 ? 18 : 4, (count / maxDist) * 100)}%` }}
                />
              </div>
              <span className="font-mono">{idx + 1}</span>
            </div>
          ))}
        </div>
      )}

      {/* RATING FORM */}
      {editing && currentUser && (
        <form
          onSubmit={handleSubmit}
          style={{
            padding: 14,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-subtle)',
            margin: '14px 0',
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label className="field-label">
                Your Score (1 – 10):{' '}
                <strong className="font-mono" style={{ color: 'var(--accent-amber)' }}>
                  {score.toFixed(1)}
                </strong>
              </label>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={score}
                onChange={(e) => setScore(Number(e.target.value))}
              />
            </div>

            <div className="field">
              <label className="field-label">Recommended Players</label>
              <input
                className="input"
                value={recommendedPlayers}
                onChange={(e) => setRecommendedPlayers(e.target.value)}
                placeholder="e.g. Best at 4"
              />
            </div>

            <div className="field full">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={playedBefore}
                  onChange={(e) => setPlayedBefore(e.target.checked)}
                />
                <span>I have played this game before</span>
              </label>
            </div>

            <div className="field full">
              <label className="field-label">
                Short Review
                <span className="field-hint">{shortReview.length} / 1000</span>
              </label>
              <textarea
                className="textarea"
                rows={3}
                maxLength={1000}
                value={shortReview}
                onChange={(e) => setShortReview(e.target.value)}
                placeholder="Share what you liked or who would enjoy this game..."
              />
            </div>
          </div>

          {error && <div className="field-error" style={{ marginTop: 8 }}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              <Check size={14} /> Save Rating
            </button>
          </div>
        </form>
      )}

      {/* MEMBER REVIEWS LIST */}
      {visibleRatings.length === 0 ? (
        <p style={{ margin: '10px 0 0', fontSize: 13.5, color: 'var(--text-muted)' }}>
          No member ratings yet. Be the first verified member to score this game!
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
          {visibleRatings.map((r) => {
            const author = userMap.get(r.userId);
            return (
              <div key={r.id} className="review-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                    onClick={() => author && onViewProfile(author.id)}
                  >
                    <span
                      className="avatar-dot"
                      style={{ background: author?.avatarColor || 'var(--accent-primary)' }}
                    >
                      {(author?.username || '?')[0].toUpperCase()}
                    </span>
                    <strong>@{author?.username || 'member'}</strong>
                    {r.playedBefore && <span className="tag-pill">Played</span>}
                    {r.recommendedPlayers && (
                      <span className="tag-pill accent">{r.recommendedPlayers}</span>
                    )}
                  </button>
                  <span
                    className="font-mono"
                    style={{
                      fontWeight: 700,
                      color: 'var(--accent-amber)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Star size={13} fill="currentColor" />
                    {r.score.toFixed(1)}
                  </span>
                </div>
                {r.shortReview && (
                  <p style={{ margin: '7px 0 0', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                    {r.shortReview}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
