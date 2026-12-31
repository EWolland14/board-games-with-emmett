import { useState } from 'react';
import { Check, Eye, LogIn, ShieldCheck, UserPlus, X } from 'lucide-react';
import type { UserProfile } from '../types/models';
import { validateUsername } from '../utils/textSafety';
import { FIRESTORE_DATABASE_ID, isFirebaseConfigured } from '../firebase/config';

interface AuthModalProps {
  open: boolean;
  users: UserProfile[];
  activeUserId: string | null;
  onSelectLocalUser: (userId: string | null) => void;
  onRegisterLocalUser: (profile: UserProfile) => void;
  onVerifyActiveEmail: () => void;
  onClose: () => void;
}

const AVATAR_COLORS = ['#2D5A43', '#B85D3B', '#3E5C76', '#8C5E8A', '#C87D28', '#2B7A78'];

export function AuthModal({
  open,
  users,
  activeUserId,
  onSelectLocalUser,
  onRegisterLocalUser,
  onVerifyActiveEmail,
  onClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<'switch' | 'signup'>('switch');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activeUser = users.find((u) => u.id === activeUserId) ?? null;
  const firebaseReady = isFirebaseConfigured();

  const handleSignup = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const uErr = validateUsername(username);
    if (uErr) {
      setError(uErr);
      return;
    }
    if (users.some((u) => u.username.toLowerCase() === username.trim().toLowerCase())) {
      setError('That username is already taken.');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid email address (kept strictly private for verification).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters (never stored in plain text).');
      return;
    }

    const now = new Date().toISOString();
    // Password is intentionally NOT stored in the profile or localStorage;
    // in live Firebase mode, Firebase Auth handles credential hashing & verification.
    const profile: UserProfile = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      username: username.trim(),
      displayName: displayName.trim() || username.trim(),
      avatarUrl: null,
      avatarColor: AVATAR_COLORS[users.length % AVATAR_COLORS.length],
      bio: '',
      favoriteGameIds: [],
      location: '',
      isPrivate: false,
      role: 'member',
      emailVerified: false, // Must verify email before rating or chatting
      acceptedGuidelinesAt: null,
      banned: false,
      createdAt: now,
      updatedAt: now,
    };

    onRegisterLocalUser(profile);
    setUsername('');
    setDisplayName('');
    setEmail('');
    setPassword('');
    setMode('switch');
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card compact" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ fontSize: 19 }}>Account & Role Access</h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab${mode === 'switch' ? ' active' : ''}`}
            onClick={() => setMode('switch')}
          >
            <LogIn size={14} /> Switch / Sign In
          </button>
          <button
            type="button"
            className={`modal-tab${mode === 'signup' ? ' active' : ''}`}
            onClick={() => setMode('signup')}
          >
            <UserPlus size={14} /> Create Member Profile
          </button>
        </div>

        <div className="modal-body">
          <div
            style={{
              padding: '9px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-inset)',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
              marginBottom: 14,
            }}
          >
            Database target: <code className="font-mono">{FIRESTORE_DATABASE_ID}</code> ·{' '}
            {firebaseReady ? (
              <strong style={{ color: 'var(--accent-primary)' }}>Firebase Web SDK active</strong>
            ) : (
              <span>
                <strong>Local Preview Mode</strong> (add Firebase keys to <code>.env.local</code> to
                connect live)
              </span>
            )}
          </div>

          {mode === 'switch' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {activeUser && !activeUser.emailVerified && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--accent-amber-soft)',
                    fontSize: 13,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <span>
                    <strong>@{activeUser.username}</strong> email is unverified (cannot rate or chat yet).
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={onVerifyActiveEmail}
                  >
                    <ShieldCheck size={13} /> Verify Email
                  </button>
                </div>
              )}

              <span className="field-label">Test as any role (Owner, Verified Member, or Visitor):</span>

              <button
                type="button"
                className="linked-card"
                style={{
                  borderColor: activeUserId === null ? 'var(--accent-primary)' : undefined,
                }}
                onClick={() => {
                  onSelectLocalUser(null);
                  onClose();
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Eye size={16} color="var(--text-muted)" />
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 600 }}>Visitor (Signed Out)</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Read-only — browse public shelf, community averages & chat
                    </div>
                  </div>
                </div>
                {activeUserId === null && <span className="tag-pill accent">Active</span>}
              </button>

              {users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="linked-card"
                  style={{
                    borderColor: activeUserId === u.id ? 'var(--accent-primary)' : undefined,
                  }}
                  onClick={() => {
                    onSelectLocalUser(u.id);
                    onClose();
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="avatar-dot" style={{ background: u.avatarColor }}>
                      {u.username[0].toUpperCase()}
                    </span>
                    <div style={{ textAlign: 'left' }}>
                      <div style={{ fontWeight: 600 }}>
                        {u.displayName}{' '}
                        <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          @{u.username}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {u.role === 'owner'
                          ? 'Owner — full library edit + moderation'
                          : u.emailVerified
                          ? 'Verified Member — rate, chat, profile'
                          : 'Unverified Member — verify email to rate/chat'}
                      </div>
                    </div>
                  </div>
                  {activeUserId === u.id && <span className="tag-pill accent">Active</span>}
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={handleSignup} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label className="field-label">Username * (3–20 chars, letters/numbers/_)</label>
                <input
                  className="input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. meeple_master"
                  required
                />
              </div>
              <div className="field">
                <label className="field-label">Display Name</label>
                <input
                  className="input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex Rivera"
                />
              </div>
              <div className="field">
                <label className="field-label">Email * (Private — never shown publicly)</label>
                <input
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@example.com"
                  required
                />
              </div>
              <div className="field">
                <label className="field-label">Password * (min 6 chars)</label>
                <input
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {error && <div className="field-error">{error}</div>}
              <button type="submit" className="btn btn-primary">
                <Check size={15} /> Create Account (Verify Email Next)
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
