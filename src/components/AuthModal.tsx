import { useState } from 'react';
import { Check, LogIn, LogOut, ShieldCheck, UserPlus, X } from 'lucide-react';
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
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [signInIdentifier, setSignInIdentifier] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activeUser = users.find((u) => u.id === activeUserId) ?? null;
  const firebaseReady = isFirebaseConfigured();

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = signInIdentifier.trim().replace(/^@/, '').toLowerCase();
    if (!cleaned) {
      setError('Enter your username to sign in.');
      return;
    }
    const found = users.find((u) => u.username.toLowerCase() === cleaned);
    if (!found) {
      setError(`No account found for "@${cleaned}". Create an account in the next tab.`);
      return;
    }
    onSelectLocalUser(found.id);
    setSignInIdentifier('');
    setSignInPassword('');
    onClose();
  };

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
      setError('Password must be at least 6 characters.');
      return;
    }

    const now = new Date().toISOString();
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
      emailVerified: true,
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
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-card compact"
        style={{ maxWidth: 460 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 style={{ fontSize: 19 }}>
            {activeUser ? `Signed in as @${activeUser.username}` : 'Account'}
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* CURRENTLY SIGNED-IN BANNER */}
        {activeUser && (
          <div
            style={{
              padding: '12px 22px',
              background: 'var(--bg-inset)',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="avatar-dot" style={{ background: activeUser.avatarColor }}>
                {activeUser.username[0].toUpperCase()}
              </span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                  {activeUser.displayName}{' '}
                  <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    @{activeUser.username}
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {activeUser.role === 'owner' ? 'Shelf Owner' : 'Member'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              {!activeUser.emailVerified && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={onVerifyActiveEmail}
                >
                  <ShieldCheck size={13} /> Verify
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onSelectLocalUser(null);
                  onClose();
                }}
              >
                <LogOut size={13} /> Sign Out
              </button>
            </div>
          </div>
        )}

        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab${mode === 'signup' ? ' active' : ''}`}
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
          >
            <UserPlus size={14} /> Create Account
          </button>
          <button
            type="button"
            className={`modal-tab${mode === 'signin' ? ' active' : ''}`}
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
          >
            <LogIn size={14} /> Sign In
          </button>
        </div>

        <div className="modal-body">
          {mode === 'signup' ? (
            <form
              onSubmit={handleSignup}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div className="field">
                <label className="field-label">Username * (3–20 chars, letters/numbers/_)</label>
                <input
                  className="input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Choose a username"
                  required
                  autoFocus
                />
              </div>
              <div className="field">
                <label className="field-label">Display Name</label>
                <input
                  className="input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div className="field">
                <label className="field-label">Email * (Never shown publicly)</label>
                <input
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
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
                <Check size={15} /> Create Account
              </button>
            </form>
          ) : (
            <form
              onSubmit={handleSignIn}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div className="field">
                <label className="field-label">Username</label>
                <input
                  className="input"
                  value={signInIdentifier}
                  onChange={(e) => setSignInIdentifier(e.target.value)}
                  placeholder="e.g. emmett"
                  required
                  autoFocus
                />
              </div>
              <div className="field">
                <label className="field-label">Password</label>
                <input
                  type="password"
                  className="input"
                  value={signInPassword}
                  onChange={(e) => setSignInPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              {error && <div className="field-error">{error}</div>}
              <button type="submit" className="btn btn-primary">
                <LogIn size={15} /> Sign In
              </button>
            </form>
          )}

          <div
            style={{
              marginTop: 14,
              fontSize: 11.5,
              color: 'var(--text-muted)',
              textAlign: 'center',
            }}
          >
            Firestore target: <code>{FIRESTORE_DATABASE_ID}</code> ·{' '}
            {firebaseReady ? 'Firebase Auth active' : 'Local browser accounts'}
          </div>
        </div>
      </div>
    </div>
  );
}
