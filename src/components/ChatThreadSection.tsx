import { useMemo, useState } from 'react';
import {
  Edit3,
  Flag,
  MessageSquare,
  Reply,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { ChatMessage, UserBlock, UserProfile } from '../types/models';
import {
  checkWriteRateLimit,
  detectFlaggedContent,
  extractYouTubeIdsFromText,
  getYouTubeEmbedUrl,
  renderSafeMarkdownHtml,
} from '../utils/textSafety';

interface ChatThreadSectionProps {
  threadId: string;
  gameId: string | null;
  title: string;
  subtitle?: string;
  loungeRules?: string;
  messages: ChatMessage[];
  users: UserProfile[];
  blocks: UserBlock[];
  currentUser: UserProfile | null;
  onPostMessage: (payload: {
    threadId: string;
    gameId: string | null;
    body: string;
    parentId: string | null;
    flaggedReason: string | null;
  }) => void;
  onEditMessage: (messageId: string, newBody: string) => void;
  onSoftDeleteMessage: (messageId: string) => void;
  onRestoreMessage: (messageId: string) => void;
  onReportMessage: (messageId: string, reason: string) => void;
  onAcceptGuidelines: () => void;
  onViewProfile: (userId: string) => void;
  onRequireAuth: () => void;
}

export function ChatThreadSection({
  threadId,
  gameId,
  title,
  subtitle,
  loungeRules,
  messages,
  users,
  blocks,
  currentUser,
  onPostMessage,
  onEditMessage,
  onSoftDeleteMessage,
  onRestoreMessage,
  onReportMessage,
  onAcceptGuidelines,
  onViewProfile,
  onRequireAuth,
}: ChatThreadSectionProps) {
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [postError, setPostError] = useState<string | null>(null);
  const [showGuidelinesPrompt, setShowGuidelinesPrompt] = useState(false);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const blockedIds = useMemo(() => {
    if (!currentUser) return new Set<string>();
    return new Set(
      blocks.filter((b) => b.blockerId === currentUser.id).map((b) => b.blockedId)
    );
  }, [blocks, currentUser]);

  const threadMessages = useMemo(
    () =>
      messages
        .filter((m) => m.threadId === threadId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [messages, threadId]
  );

  const hiddenBlockedCount = useMemo(
    () => threadMessages.filter((m) => blockedIds.has(m.userId)).length,
    [threadMessages, blockedIds]
  );

  const visibleMessages = useMemo(
    () => threadMessages.filter((m) => !blockedIds.has(m.userId)),
    [threadMessages, blockedIds]
  );

  const topLevel = useMemo(
    () => visibleMessages.filter((m) => !m.parentId),
    [visibleMessages]
  );

  const repliesByParent = useMemo(() => {
    const map = new Map<string, ChatMessage[]>();
    for (const m of visibleMessages) {
      if (!m.parentId) continue;
      const list = map.get(m.parentId) ?? [];
      list.push(m);
      map.set(m.parentId, list);
    }
    return map;
  }, [visibleMessages]);

  const canPost = Boolean(currentUser && currentUser.emailVerified && !currentUser.banned);
  const isOwner = currentUser?.role === 'owner';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPostError(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!currentUser.emailVerified) {
      setPostError('Please verify your email before posting in chat.');
      return;
    }
    if (currentUser.banned) {
      setPostError('Your account is suspended from posting.');
      return;
    }
    if (!currentUser.acceptedGuidelinesAt) {
      setShowGuidelinesPrompt(true);
      return;
    }
    const trimmed = body.trim();
    if (!trimmed) return;
    if (trimmed.length > 1000) {
      setPostError('Messages must be 1,000 characters or fewer.');
      return;
    }

    const rate = checkWriteRateLimit(currentUser.id, 10);
    if (!rate.allowed) {
      setPostError(`Rate limit reached (10 messages/min). Try again in ${rate.retryAfterSec}s.`);
      return;
    }

    // Profanity/link filter flags messages for review rather than silently blocking
    const flaggedReason = detectFlaggedContent(trimmed);

    onPostMessage({
      threadId,
      gameId,
      body: trimmed,
      parentId: replyTo?.id ?? null,
      flaggedReason,
    });
    setBody('');
    setReplyTo(null);
  };

  const renderMessage = (msg: ChatMessage, isReply = false) => {
    const author = userMap.get(msg.userId);
    const isAuthor = currentUser?.id === msg.userId;
    const ytIds = msg.deleted ? [] : extractYouTubeIdsFromText(msg.body);

    return (
      <div
        key={msg.id}
        className={`chat-msg${isReply ? ' is-reply' : ''}${msg.deleted ? ' is-deleted' : ''}`}
      >
        <div className="chat-msg-header">
          <button
            type="button"
            className="link-btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
            onClick={() => author && onViewProfile(author.id)}
          >
            <span
              className="avatar-dot"
              style={{ background: author?.avatarColor || 'var(--accent-primary)' }}
            >
              {(author?.username || '?')[0].toUpperCase()}
            </span>
            <strong>@{author?.username || 'member'}</strong>
            {author?.role === 'owner' && <span className="tag-pill accent">Owner</span>}
          </button>

          <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {new Date(msg.createdAt).toLocaleDateString()}
            {msg.editedAt ? ' (edited)' : ''}
          </span>
        </div>

        {msg.deleted ? (
          <div style={{ fontStyle: 'italic', color: 'var(--text-muted)', fontSize: 13.5, marginTop: 4 }}>
            Message removed{msg.deletedByRole === 'owner' ? ' by moderator' : ''}.
            {isOwner && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ marginLeft: 8 }}
                onClick={() => onRestoreMessage(msg.id)}
              >
                <RotateCcw size={12} /> Restore
              </button>
            )}
          </div>
        ) : editingId === msg.id ? (
          <div style={{ marginTop: 8 }}>
            <textarea
              className="textarea"
              rows={2}
              maxLength={1000}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (editDraft.trim()) {
                    onEditMessage(msg.id, editDraft.trim());
                    setEditingId(null);
                  }
                }}
              >
                Save
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditingId(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              className="chat-msg-body"
              dangerouslySetInnerHTML={{ __html: renderSafeMarkdownHtml(msg.body) }}
            />
            {ytIds.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, marginTop: 8 }}>
                {ytIds.map((vid) => (
                  <div key={vid} className="video-frame" style={{ borderRadius: 8, overflow: 'hidden' }}>
                    <iframe
                      src={getYouTubeEmbedUrl(vid)}
                      title="Embedded YouTube video"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="chat-msg-actions">
              {canPost && !isReply && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setReplyTo(msg);
                    if (author) setBody((prev) => (prev ? prev : `@${author.username} `));
                  }}
                >
                  <Reply size={12} /> Reply
                </button>
              )}
              {isAuthor && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setEditingId(msg.id);
                    setEditDraft(msg.body);
                  }}
                >
                  <Edit3 size={12} /> Edit
                </button>
              )}
              {(isAuthor || isOwner) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onSoftDeleteMessage(msg.id)}
                >
                  <Trash2 size={12} /> Remove
                </button>
              )}
              {currentUser && !isAuthor && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setReportingId(msg.id);
                    setReportReason('');
                  }}
                >
                  <Flag size={12} /> Report
                </button>
              )}
            </div>

            {reportingId === msg.id && (
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <input
                  className="input"
                  style={{ padding: '6px 10px', fontSize: 13 }}
                  placeholder="Why are you reporting this message?"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    if (reportReason.trim()) {
                      onReportMessage(msg.id, reportReason.trim());
                      setReportingId(null);
                    }
                  }}
                >
                  Submit
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setReportingId(null)}
                >
                  Cancel
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <section className="panel">
      <div style={{ marginBottom: 14 }}>
        <h2 className="panel-title" style={{ marginBottom: 4 }}>
          <MessageSquare size={17} color="var(--accent-primary)" />
          {title} ({visibleMessages.length})
        </h2>
        {subtitle && (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{subtitle}</p>
        )}
      </div>

      {loungeRules && (
        <div
          style={{
            padding: '10px 13px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-subtle)',
            fontSize: 12.5,
            color: 'var(--text-secondary)',
            whiteSpace: 'pre-line',
            marginBottom: 14,
          }}
        >
          <strong style={{ color: 'var(--text-primary)' }}>Community Guidelines:</strong>
          {'\n'}
          {loungeRules}
        </div>
      )}

      {hiddenBlockedCount > 0 && (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
          {hiddenBlockedCount} message(s) hidden from blocked users.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
        {topLevel.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
            No messages yet — start the conversation! Supports **bold**, *italics*, @mentions, and YouTube links.
          </p>
        ) : (
          topLevel.map((msg) => (
            <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {renderMessage(msg, false)}
              {(repliesByParent.get(msg.id) ?? []).map((rep) => renderMessage(rep, true))}
            </div>
          ))
        )}
      </div>

      {/* COMPOSER */}
      {currentUser ? (
        <form onSubmit={handleSubmit}>
          {replyTo && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 12,
                padding: '6px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--accent-primary-soft)',
                marginBottom: 6,
              }}
            >
              <span>
                Replying to @{userMap.get(replyTo.userId)?.username || 'member'}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setReplyTo(null)}
              >
                Cancel
              </button>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <textarea
              className="textarea"
              style={{ minHeight: 54, flex: 1 }}
              maxLength={1000}
              disabled={!canPost}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                canPost
                  ? 'Write a comment… (**bold**, *italics*, @username, or paste a YouTube link)'
                  : currentUser.banned
                  ? 'Your account is suspended from posting.'
                  : 'Verify your email address to join the chat.'
              }
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!canPost || !body.trim()}
            >
              <Send size={15} />
              Post
            </button>
          </div>
          {postError && (
            <div className="field-error" style={{ marginTop: 6 }}>
              {postError}
            </div>
          )}
        </form>
      ) : (
        <div
          style={{
            padding: 12,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-inset)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Visitors can browse all public discussions. Sign in with a verified account to post.
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={onRequireAuth}>
            Sign In / Create Account
          </button>
        </div>
      )}

      {/* FIRST-TIME GUIDELINES ACCEPTANCE MODAL */}
      {showGuidelinesPrompt && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuidelinesPrompt(false)}
        >
          <div className="modal-card compact" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18 }}>
                <ShieldCheck size={20} color="var(--accent-primary)" />
                Community Guidelines
              </h2>
            </div>
            <div className="modal-body">
              <p style={{ margin: '0 0 10px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Before posting your first message, please accept the lounge guidelines:
              </p>
              <div
                style={{
                  padding: 12,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-inset)',
                  whiteSpace: 'pre-line',
                  fontSize: 13.5,
                }}
              >
                {loungeRules ||
                  '1. Be kind and respectful.\n2. No campaign spoilers without warning.\n3. Never share private personal info.'}
              </div>
            </div>
            <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowGuidelinesPrompt(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onAcceptGuidelines();
                  setShowGuidelinesPrompt(false);
                }}
              >
                I Accept Guidelines
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
