import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  Edit3,
  Flag,
  Lock,
  MapPin,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import type { Friendship, Game, UserBlock, UserProfile } from '../types/models';
import { validateUsername } from '../utils/textSafety';

interface ProfileViewProps {
  profile: UserProfile;
  allUsers: UserProfile[];
  currentUser: UserProfile | null;
  games: Game[];
  blocks: UserBlock[];
  friendship?: Friendship | null;
  onBack: () => void;
  onSelectGame: (gameId: string) => void;
  onUpdateProfile: (updated: UserProfile) => void;
  onSendFriendRequest?: (targetUserId: string) => void;
  onAcceptFriendRequest?: (friendshipId: string) => void;
  onRemoveFriendship?: (friendshipId: string) => void;
  onToggleBlock: (targetUserId: string) => void;
  onReportProfile: (targetUserId: string, reason: string) => void;
}

export function ProfileView({
  profile,
  allUsers,
  currentUser,
  games,
  blocks,
  friendship,
  onBack,
  onSelectGame,
  onUpdateProfile,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRemoveFriendship,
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

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isSelf && !editing && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditing(true)}
            >
              <Edit3 size={14} /> Edit Profile
            </button>
          )}
          {currentUser && !isSelf && (
            <>
              {!friendship && onSendFriendRequest && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onSendFriendRequest(profile.id)}
                >
                  <UserPlus size={14} /> Send Friend Request
                </button>
              )}
              {friendship?.status === 'pending' &&
                friendship.recipientId === currentUser.id &&
                onAcceptFriendRequest && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onAcceptFriendRequest(friendship.id)}
                  >
                    <Check size={14} /> Accept Friend Request
                  </button>
                )}
              {friendship?.status === 'pending' &&
                friendship.requesterId === currentUser.id &&
                onRemoveFriendship && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onRemoveFriendship(friendship.id)}
                  >
                    Request Sent · Cancel
                  </button>
                )}
              {friendship?.status === 'accepted' && onRemoveFriendship && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onRemoveFriendship(friendship.id)}
                  title="Remove friend"
                >
                  <UserCheck size={14} /> Friends <UserMinus size={12} style={{ marginLeft: 4, opacity: 0.7 }} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onToggleBlock(profile.id)}
              >
                <Ban size={14} />
                {isBlocked ? 'Unblock' : 'Block'}
              </button>
              <button
                type="button"
                className="btn btn-danger-soft btn-sm"
                onClick={() => setReporting((v) => !v)}
              >
                <Flag size={14} /> Report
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
              Submit
            </button>
          </div>
        </div>
      )}

      <section className="panel" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
          {profile.avatarUrl ? (
            <img src={profile.avatarUrl} alt={profile.username} className="profile-avatar-lg" />
          ) : (
            <div className="profile-avatar-lg" style={{ background: profile.avatarColor }}>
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
              {profile.role === 'owner' && <span className="tag-pill accent">Owner</span>}
              {profile.isPrivate && (
                <span className="tag-pill">
                  <Lock size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  Private
                </span>
              )}
            </div>

            {canViewFull ? (
              <>
                {profile.bio && (
                  <p style={{ margin: '8px 0', color: 'var(--text-secondary)', maxWidth: 640 }}>
                    {profile.bio}
                  </p>
                )}
                <div style={{ display: 'flex', gap: 14, fontSize: 13, color: 'var(--text-muted)' }}>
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
                This profile is private.
              </p>
            )}
          </div>
        </div>
      </section>

      {editing && isSelf && (
        <form className="panel" style={{ marginBottom: 20 }} onSubmit={handleSave}>
          <h2 className="panel-title">Edit Profile</h2>
          <div className="form-grid">
            <div className="field">
              <label className="field-label">Username</label>
              <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="field">
              <label className="field-label">Display Name</label>
              <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div className="field">
              <label className="field-label">Location (City / State)</label>
              <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <label className="checkbox-row">
                <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
                <span>Private profile</span>
              </label>
            </div>
            <div className="field full">
              <label className="field-label">
                Bio <span className="field-hint">{bio.length} / 280</span>
              </label>
              <textarea className="textarea" rows={2} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <div className="field full">
              <span className="field-label">Favorite Games (Up to 5)</span>
              <div className="pill-selector">
                {games.map((g) => {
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
                <Upload size={14} /> Upload Avatar
              </button>
            </div>
          </div>
          {formError && <div className="field-error" style={{ marginTop: 8 }}>{formError}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <Check size={15} /> Save
            </button>
          </div>
        </form>
      )}

      {canViewFull && (
        <section className="panel">
          <h2 className="panel-title">Favorite Games on the Shelf</h2>
          {profile.favoriteGameIds.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13.5 }}>
              No favorites picked yet.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {profile.favoriteGameIds.map((gid) => {
                const g = gameMap.get(gid);
                if (!g) return null;
                return (
                  <div key={gid} className="linked-card" onClick={() => onSelectGame(gid)}>
                    <strong className="font-display">{g.title}</strong>
                    <span className="tag-pill">{g.yearPublished ?? ''}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
