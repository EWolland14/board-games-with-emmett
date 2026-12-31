import { useState } from 'react';
import { Check, Dices, LogIn, LogOut, ShieldCheck, UserPlus, X } from 'lucide-react';
import type { UserProfile } from '../types/models';
import { validateUsername } from '../utils/textSafety';
import { FIRESTORE_DATABASE_ID, isFirebaseConfigured } from '../firebase/config';
import { firebaseUserToProfile, signInWithGooglePopup } from '../firebase/authService';
import { saveLocalCredential, verifyLocalCredential } from '../storage/localStore';

interface AuthModalProps {
  open: boolean;
  isWelcomePrompt?: boolean;
  users: UserProfile[];
  activeUserId: string | null;
  onSelectLocalUser: (userId: string | null) => void;
  onRegisterLocalUser: (profile: UserProfile) => void;
  onGoogleAuthSuccess: (profile: UserProfile) => void;
  onVerifyActiveEmail: () => void;
  onDismissWelcome?: () => void;
  onClose: () => void;
}

const AVATAR_COLORS = ['#2D5A43', '#B85D3B', '#3E5C76', '#8C5E8A', '#C87D28', '#2B7A78'];

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthModal({
  open,
  isWelcomePrompt = false,
  users,
  activeUserId,
  onSelectLocalUser,
  onRegisterLocalUser,
  onGoogleAuthSuccess,
  onVerifyActiveEmail,
  onDismissWelcome,
  onClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [signInIdentifier, setSignInIdentifier] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [showLocalGoogleForm, setShowLocalGoogleForm] = useState(false);
  const [googleLocalName, setGoogleLocalName] = useState('');
  const [googleLocalEmail, setGoogleLocalEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activeUser = users.find((u) => u.id === activeUserId) ?? null;
  const firebaseReady = isFirebaseConfigured();

  const handleClose = () => {
    setError(null);
    setShowLocalGoogleForm(false);
    if (isWelcomePrompt && onDismissWelcome) {
      onDismissWelcome();
    } else {
      onClose();
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    if (!firebaseReady) {
      setShowLocalGoogleForm((v) => !v);
      return;
    }

    setGoogleBusy(true);
    const res = await signInWithGooglePopup();
    setGoogleBusy(false);

    if (!res.ok || !res.user) {
      if (res.error === 'FIREBASE_NOT_CONFIGURED') {
        setShowLocalGoogleForm(true);
      } else {
        setError(res.error ?? 'Could not complete Google Sign-In.');
      }
      return;
    }

    const profile = firebaseUserToProfile(res.user, users);
    onGoogleAuthSuccess(profile);
    onClose();
  };

  /**
   * Local preview fallback for Google Sign-In when Firebase Web keys are not set yet.
   * Always assigns `role: 'member'` so nobody can spoof the shelf owner role.
   */
  const handleLocalGoogleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = googleLocalEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter your Google email address.');
      return;
    }
    const base = cleanEmail
      .split('@')[0]
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
    const desiredName = (googleLocalName.trim() || base || 'Player').slice(0, 40);

    // If this non-owner member already exists locally, auto-sign them back in!
    const existingMember = users.find(
      (u) => u.role !== 'owner' && u.username.toLowerCase() === base.toLowerCase()
    );
    if (existingMember) {
      onSelectLocalUser(existingMember.id);
      setShowLocalGoogleForm(false);
      onClose();
      return;
    }

    let candidate = base.length >= 3 ? base.slice(0, 20) : `player_${Date.now().toString(36).slice(-4)}`;
    if (users.some((u) => u.username.toLowerCase() === candidate.toLowerCase())) {
      candidate = `${candidate.slice(0, 14)}_${Math.random().toString(36).slice(2, 6)}`;
    }

    const now = new Date().toISOString();
    const profile: UserProfile = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      username: candidate,
      displayName: desiredName,
      avatarUrl: null,
      avatarColor: AVATAR_COLORS[users.length % AVATAR_COLORS.length],
      bio: '',
      favoriteGameIds: [],
      location: '',
      isPrivate: false,
      role: 'member', // Never elevate unverified local emails to owner
      emailVerified: true,
      acceptedGuidelinesAt: null,
      banned: false,
      createdAt: now,
      updatedAt: now,
    };
    onGoogleAuthSuccess(profile);
    setShowLocalGoogleForm(false);
    setGoogleLocalName('');
    setGoogleLocalEmail('');
    onClose();
  };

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
      setError(`No account found for "@${cleaned}". Create an account in the Create Account tab.`);
      return;
    }
    const check = verifyLocalCredential(found.username, signInPassword, found.role === 'owner');
    if (!check.ok) {
      setError(check.error ?? 'Incorrect password.');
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
      setError('Enter a valid email address (kept strictly private).');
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

    saveLocalCredential(profile.username, password);
    onRegisterLocalUser(profile);
    setUsername('');
    setDisplayName('');
    setEmail('');
    setPassword('');
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={handleClose}>
      <div
        className="modal-card compact"
        style={{ maxWidth: 468 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark" style={{ width: 32, height: 32 }}>
              <Dices size={16} />
            </div>
            <div>
              <h2 style={{ fontSize: 18, lineHeight: 1.15 }}>
                {activeUser
                  ? `Signed in as @${activeUser.username}`
                  : isWelcomePrompt
                    ? 'Welcome to Emmett’s Shelf'
                    : 'Sign In or Create Account'}
              </h2>
              {!activeUser && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Returning accounts sign in automatically.
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={handleClose}
            aria-label="Close"
          >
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
              {activeUser.avatarUrl ? (
                <img
                  src={activeUser.avatarUrl}
                  alt={activeUser.displayName}
                  className="avatar-dot"
                  style={{ objectFit: 'cover' }}
                />
              ) : (
                <span className="avatar-dot" style={{ background: activeUser.avatarColor }}>
                  {activeUser.username[0].toUpperCase()}
                </span>
              )}
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                  {activeUser.displayName}{' '}
                  <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    @{activeUser.username}
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {activeUser.role === 'owner' ? 'Shelf Owner' : 'Member · Auto-login enabled'}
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

        <div className="modal-body" style={{ paddingBottom: 18 }}>
          {!activeUser && isWelcomePrompt && (
            <p
              style={{
                margin: '0 0 14px',
                fontSize: 13.5,
                color: 'var(--text-secondary)',
                lineHeight: 1.5,
              }}
            >
              Create a free account to chat in the Lounge, track game nights, and upload photos of
              you playing.
            </p>
          )}

          {/* GOOGLE SIGN-IN CTA */}
          <button
            type="button"
            className="btn google-signin-btn"
            disabled={googleBusy}
            onClick={handleGoogleClick}
          >
            <GoogleIcon />
            <span>{googleBusy ? 'Connecting to Google…' : 'Continue with Google'}</span>
          </button>

          {showLocalGoogleForm && !firebaseReady && (
            <form
              onSubmit={handleLocalGoogleSubmit}
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-inset)',
                border: '1px solid var(--border-strong)',
                display: 'flex',
                flexDirection: 'column',
                gap: 9,
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                Enter your Google email &amp; name to sign in now (auto-login saved on this device).
                Live one-tap Google OAuth activates automatically once Firebase Web keys are set in
                Cloud Run.
              </div>
              <input
                className="input"
                type="email"
                value={googleLocalEmail}
                onChange={(e) => setGoogleLocalEmail(e.target.value)}
                placeholder="you@gmail.com"
                required
              />
              <input
                className="input"
                value={googleLocalName}
                onChange={(e) => setGoogleLocalName(e.target.value)}
                placeholder="Your Name"
              />
              <button type="submit" className="btn btn-primary btn-sm">
                <Check size={14} /> Continue as Member
              </button>
            </form>
          )}

          <div className="auth-divider">
            <span>or use username &amp; email</span>
          </div>

          <div className="segmented" style={{ width: '100%', marginBottom: 14 }}>
            <button
              type="button"
              className={`segmented-btn${mode === 'signup' ? ' active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
            >
              <UserPlus size={14} /> Create Account
            </button>
            <button
              type="button"
              className={`segmented-btn${mode === 'signin' ? ' active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
            >
              <LogIn size={14} /> Sign In
            </button>
          </div>

          {mode === 'signup' ? (
            <form
              onSubmit={handleSignup}
              style={{ display: 'flex', flexDirection: 'column', gap: 11 }}
            >
              <div className="field">
                <label className="field-label">Username * (3–20 chars, letters/numbers/_)</label>
                <input
                  className="input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Choose a username"
                  required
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
                <Check size={15} /> Create Account &amp; Stay Signed In
              </button>
            </form>
          ) : (
            <form
              onSubmit={handleSignIn}
              style={{ display: 'flex', flexDirection: 'column', gap: 11 }}
            >
              <div className="field">
                <label className="field-label">Username</label>
                <input
                  className="input"
                  value={signInIdentifier}
                  onChange={(e) => setSignInIdentifier(e.target.value)}
                  placeholder="Your username"
                  required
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
                  required
                />
              </div>
              {error && <div className="field-error">{error}</div>}
              <button type="submit" className="btn btn-primary">
                <LogIn size={15} /> Sign In &amp; Remember Me
              </button>
            </form>
          )}

          {!activeUser && isWelcomePrompt && onDismissWelcome && (
            <div style={{ marginTop: 14, textAlign: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 12.5, color: 'var(--text-muted)' }}
                onClick={onDismissWelcome}
              >
                Just browse the shelf for now
              </button>
            </div>
          )}

          <div
            style={{
              marginTop: 12,
              fontSize: 11,
              color: 'var(--text-muted)',
              textAlign: 'center',
            }}
          >
            {firebaseReady
              ? `Google Sign-In active · Firestore (${FIRESTORE_DATABASE_ID})`
              : `Auto-login active · Ready for Google OAuth via Firebase`}
          </div>
        </div>
      </div>
    </div>
  );
}
