import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  Edit3,
  Flag,
  Lock,
  MapPin,
  Star,
  Upload,
} from 'lucide-react';
import type { CommunityRating, Game, UserBlock, UserProfile } from '../types/models';
import { validateUsername } from '../utils/textSafety';

interface ProfileViewProps {
  profile: UserProfile;
  allUsers: UserProfile[];
  currentUser: UserProfile | null;
  games: Game[];
  communityRatings: CommunityRating[];
  blocks: UserBlock[];
  onBack: () => void;
  onSelectGame: (gameId: string) => void;
  onUpdateProfile: (updated: UserProfile) => void;
  onToggleBlock: (targetUserId: string) => void;
  onReportProfile: (targetUserId: string, reason: string) => void;
}

export function ProfileView({
  profile,
  allUsers,
  currentUser,
  games,
  communityRatings,
  blocks,
  onBack,
  onSelectGame,
  onUpdateProfile,
  onToggleBlock,
  onReportProfile,
}: ProfileViewProps) {
  const isSelf = currentUser?.id === profile.id;
  const isOwner = currentUser?.role === 'owner';
  const canViewFull = !profile.isPrivate || isSelf || isOwner;
  const isBlocked = Boolean(
    currentUser &&
      blocks.some((b) => b.blockerId === currentUser.id && b.blockedId === profile.id)
  );

  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [location, setLocation] = useState(profile.location);
  const [isPrivate, setIsPrivate] = useState(profile.isPrivate);
  const [favoriteGameIds, setFavoriteGameIds] = useState<string[]>(profile.favoriteGameIds);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl);
  const [formError, setFormError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const gameMap = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);

  const userRatings = useMemo(
    () =>
      communityRatings
        .filter((r) => r.userId === profile.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [communityRatings, profile.id]
  );

  const avgGiven = useMemo(() => {
    if (userRatings.length === 0) return null;
    return (
      userRatings.reduce((sum, r) => sum + r.score, 0) / userRatings.length
    ).toFixed(1);
  }, [userRatings]);

  const mostRatedCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of userRatings) {
      const g = gameMap.get(r.gameId);
      if (!g) continue;
      for (const m of g.mechanics) counts.set(m, (counts.get(m) ?? 0) + 1);
    }
    const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
    return top ? top[0] : '—';
  }, [userRatings, gameMap]);

  const handleAvatarFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const uErr = validateUsername(username);
    if (uErr) {
      setFormError(uErr);
      return;
    }
    const conflict = allUsers.some(
      (u) => u.id !== profile.id && u.username.toLowerCase() === username.trim().toLowerCase()
    );
    if (conflict) {
      setFormError('That username is already taken.');
      return;
    }
    if (bio.trim().length > 280) {
      setFormError('Bio must be 280 characters or fewer.');
      return;
    }
    onUpdateProfile({
      ...profile,
      username: username.trim(),
      displayName: displayName.trim() || username.trim(),
      bio: bio.trim(),
      location: location.trim(),
      isPrivate,
      favoriteGameIds: favoriteGameIds.slice(0, 5),
      avatarUrl,
      updatedAt: new Date().toISOString(),
    });
    setEditing(false);
    setFormError(null);
  };

  return (
    <div>
      <div className="detail-back-row">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> Back
        </button>

        <div style={{ display: 'flex', gap: 8 }}>
          {isSelf && !editing && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditing(true)}
            >
              <Edit3 size={14} /> Edit My Profile
            </button>
          )}
          {currentUser && !isSelf && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onToggleBlock(profile.id)}
              >
                <Ban size={14} />
                {isBlocked ? 'Unblock User' : 'Block User'}
              </button>
              <button
                type="button"
                className="btn btn-danger-soft btn-sm"
                onClick={() => setReporting((v) => !v)}
              >
                <Flag size={14} /> Report Profile
              </button>
            </>
          )}
        </div>
      </div>

      {reporting && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason for reporting this profile..."
            />
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                if (reportReason.trim()) {
                  onReportProfile(profile.id, reportReason.trim());
                  setReporting(false);
                  setReportReason('');
                }
              }}
            >
              Submit Report
            </button>
          </div>
        </div>
      )}

      {/* PROFILE HERO */}
      <section className="panel" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.username}
              className="profile-avatar-lg"
            />
          ) : (
            <div
              className="profile-avatar-lg"
              style={{ background: profile.avatarColor }}
            >
              {profile.username[0].toUpperCase()}
            </div>
          )}

          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 className="page-title" style={{ fontSize: 28 }}>
                {canViewFull ? profile.displayName : `@${profile.username}`}
              </h1>
              <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                @{profile.username}
              </span>
              {profile.role === 'owner' && <span className="tag-pill accent">Shelf Owner</span>}
              {profile.isPrivate && (
                <span className="tag-pill">
                  <Lock size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  Private Profile
                </span>
              )}
              {profile.banned && <span className="tag-pill danger">Suspended</span>}
            </div>

            {canViewFull ? (
              <>
                {profile.bio && (
                  <p style={{ margin: '8px 0', color: 'var(--text-secondary)', maxWidth: 640 }}>
                    {profile.bio}
                  </p>
                )}
                <div style={{ display: 'flex', gap: 14, fontSize: 13, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                  {profile.location && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <MapPin size={13} /> {profile.location}
                    </span>
                  )}
                  <span>Joined {new Date(profile.createdAt).toLocaleDateString()}</span>
                </div>
              </>
            ) : (
              <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--text-muted)' }}>
                This member’s profile is private. Only their username and avatar are shown.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* EDIT PROFILE FORM */}
      {editing && isSelf && (
        <form className="panel" style={{ marginBottom: 20 }} onSubmit={handleSave}>
          <h2 className="panel-title">Edit Your Profile</h2>
          <div className="form-grid">
            <div className="field">
              <label className="field-label">Username (3–20 chars, letters/numbers/_)</label>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">Display Name</label>
              <input
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">Location (City / State only)</label>
              <input
                className="input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Boston, MA"
              />
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                />
                <span>Private profile (show only username & avatar)</span>
              </label>
            </div>
            <div className="field full">
              <label className="field-label">
                Bio <span className="field-hint">{bio.length} / 280</span>
              </label>
              <textarea
                className="textarea"
                rows={2}
                maxLength={280}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>
            <div className="field full">
              <span className="field-label">Favorite Games (Pick up to 5)</span>
              <div className="pill-selector">
                {games
                  .filter((g) => !g.isExpansion)
                  .map((g) => {
                    const active = favoriteGameIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        className={`pill-option${active ? ' selected' : ''}`}
                        onClick={() =>
                          setFavoriteGameIds((prev) =>
                            active
                              ? prev.filter((id) => id !== g.id)
                              : prev.length < 5
                              ? [...prev, g.id]
                              : prev
                          )
                        }
                      >
                        {g.title}
                      </button>
                    );
                  })}
              </div>
            </div>
            <div className="field full">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => handleAvatarFile(e.target.files?.[0])}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ width: 'fit-content' }}
                onClick={() => avatarInputRef.current?.click()}
              >
                <Upload size={14} /> Upload Avatar Photo
              </button>
            </div>
          </div>
          {formError && <div className="field-error" style={{ marginTop: 8 }}>{formError}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <Check size={15} /> Save Profile
            </button>
          </div>
        </form>
      )}

      {/* STATS, FAVORITES & RATING HISTORY */}
      {canViewFull && (
        <>
          <div className="detail-stats-strip" style={{ marginBottom: 20 }}>
            <div className="stat-tile">
              <div className="stat-tile-label">Games Rated</div>
              <div className="stat-tile-value">{userRatings.length}</div>
            </div>
            <div className="stat-tile">
              <div className="stat-tile-label">Avg Score Given</div>
              <div className="stat-tile-value" style={{ color: 'var(--accent-amber)' }}>
                {avgGiven ?? '—'}
              </div>
            </div>
            <div className="stat-tile">
              <div className="stat-tile-label">Most-Rated Category</div>
              <div className="stat-tile-value" style={{ fontSize: 14.5 }}>
                {mostRatedCategory}
              </div>
            </div>
          </div>

          <div className="detail-grid">
            <section className="panel">
              <h2 className="panel-title">Favorite Games</h2>
              {profile.favoriteGameIds.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13.5 }}>
                  No favorite games selected yet.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {profile.favoriteGameIds.map((gid) => {
                    const g = gameMap.get(gid);
                    if (!g) return null;
                    return (
                      <div
                        key={gid}
                        className="linked-card"
                        onClick={() => onSelectGame(gid)}
                      >
                        <strong className="font-display">{g.title}</strong>
                        <span className="tag-pill accent">{g.yearPublished ?? ''}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="panel">
              <h2 className="panel-title">Rating History ({userRatings.length})</h2>
              {userRatings.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13.5 }}>
                  No community ratings submitted yet.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {userRatings.map((r) => {
                    const g = gameMap.get(r.gameId);
                    return (
                      <div key={r.id} className="review-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="link-btn font-display"
                            style={{ fontWeight: 600 }}
                            onClick={() => g && onSelectGame(g.id)}
                          >
                            {g?.title || 'Game'}
                          </button>
                          <span className="font-mono" style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>
                            <Star size={12} fill="currentColor" style={{ verticalAlign: '-1px', marginRight: 3 }} />
                            {r.score.toFixed(1)}
                          </span>
                        </div>
                        {r.shortReview && (
                          <p style={{ margin: '5px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                            {r.shortReview}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
