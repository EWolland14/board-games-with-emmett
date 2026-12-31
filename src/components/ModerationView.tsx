import { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Flag,
  History,
  RotateCcw,
  Shield,
  Trash2,
} from 'lucide-react';
import type {
  AuditLogEntry,
  ChatMessage,
  ModerationReport,
  ReportStatus,
  UserProfile,
} from '../types/models';

interface ModerationViewProps {
  reports: ModerationReport[];
  comments: ChatMessage[];
  users: UserProfile[];
  auditLogs: AuditLogEntry[];
  loungeRules: string;
  onResolveReport: (reportId: string, status: ReportStatus, note?: string) => void;
  onSoftDeleteComment: (commentId: string) => void;
  onRestoreComment: (commentId: string) => void;
  onToggleBanUser: (userId: string) => void;
  onUpdateLoungeRules: (rules: string) => void;
}

export function ModerationView({
  reports,
  comments,
  users,
  auditLogs,
  loungeRules,
  onResolveReport,
  onSoftDeleteComment,
  onRestoreComment,
  onToggleBanUser,
  onUpdateLoungeRules,
}: ModerationViewProps) {
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'all'>('open');
  const [rulesDraft, setRulesDraft] = useState(loungeRules);

  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const commentMap = useMemo(() => new Map(comments.map((c) => [c.id, c])), [comments]);

  const filteredReports = useMemo(
    () =>
      reports
        .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [reports, statusFilter]
  );

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Owner Moderation Queue</h1>
          <p className="page-subtitle">
            Review member & auto-flagged reports, manage bans, update lounge rules, and inspect the audit log.
          </p>
        </div>
      </header>

      <div className="detail-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* REPORTS QUEUE */}
          <section className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title" style={{ margin: 0 }}>
                <Flag size={17} color="var(--accent-danger)" />
                Reports ({filteredReports.length})
              </h2>
              <div className="segmented">
                {(['open', 'reviewed', 'actioned', 'dismissed', 'all'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`segmented-btn${statusFilter === s ? ' active' : ''}`}
                    onClick={() => setStatusFilter(s)}
                  >
                    {s[0].toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {filteredReports.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
                No reports in this queue.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {filteredReports.map((rep) => {
                  const reporter =
                    rep.reporterId === 'system-filter'
                      ? 'Auto-Moderation Filter'
                      : `@${userMap.get(rep.reporterId)?.username || 'member'}`;
                  const targetComment =
                    rep.targetType === 'comment' ? commentMap.get(rep.targetId) : null;
                  const targetUser =
                    rep.targetType === 'profile'
                      ? userMap.get(rep.targetId)
                      : targetComment
                      ? userMap.get(targetComment.userId)
                      : null;

                  return (
                    <div key={rep.id} className="review-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <span className={`tag-pill ${rep.status === 'open' ? 'danger' : 'accent'}`}>
                            {rep.status}
                          </span>
                          <span className="tag-pill">{rep.targetType}</span>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            by {reporter}
                          </span>
                        </div>
                        <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {new Date(rep.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <p style={{ margin: '8px 0', fontSize: 13.5 }}>
                        <strong>Reason:</strong> {rep.reason}
                      </p>

                      {targetComment && (
                        <div
                          style={{
                            padding: '8px 10px',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: 13,
                            marginBottom: 8,
                          }}
                        >
                          <strong>@{targetUser?.username || 'member'}:</strong>{' '}
                          {targetComment.deleted ? <em>(Message removed)</em> : targetComment.body}
                        </div>
                      )}

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {targetComment && !targetComment.deleted && (
                          <button
                            type="button"
                            className="btn btn-danger-soft btn-sm"
                            onClick={() => {
                              onSoftDeleteComment(targetComment.id);
                              onResolveReport(rep.id, 'actioned', 'Comment removed');
                            }}
                          >
                            <Trash2 size={13} /> Remove Comment
                          </button>
                        )}
                        {targetComment && targetComment.deleted && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onRestoreComment(targetComment.id)}
                          >
                            <RotateCcw size={13} /> Restore Comment
                          </button>
                        )}
                        {targetUser && targetUser.role !== 'owner' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              onToggleBanUser(targetUser.id);
                              onResolveReport(rep.id, 'actioned', 'User ban toggled');
                            }}
                          >
                            <Ban size={13} /> {targetUser.banned ? 'Unban' : 'Ban'} @{targetUser.username}
                          </button>
                        )}
                        {rep.status === 'open' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => onResolveReport(rep.id, 'dismissed')}
                          >
                            <CheckCircle2 size={13} /> Dismiss
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* AUDIT LOG */}
          <section className="panel">
            <h2 className="panel-title">
              <History size={17} color="var(--accent-primary)" />
              Owner Audit Log ({auditLogs.length})
            </h2>
            {auditLogs.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
                No moderation actions recorded yet. Every delete, restore, ban, or rule change is logged here.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {auditLogs.slice(0, 20).map((entry) => (
                  <div key={entry.id} className="resource-row">
                    <div>
                      <span className="tag-pill" style={{ marginRight: 8 }}>
                        {entry.action}
                      </span>
                      <span style={{ fontSize: 13 }}>{entry.summary}</span>
                    </div>
                    <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: MEMBERS & LOUNGE RULES */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section className="panel">
            <h2 className="panel-title">
              <Shield size={17} color="var(--accent-primary)" />
              Community Members ({users.length})
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {users.map((u) => (
                <div key={u.id} className="resource-row">
                  <div>
                    <strong>@{u.username}</strong>{' '}
                    <span className="tag-pill">{u.role}</span>
                    {!u.emailVerified && <span className="tag-pill amber">Unverified</span>}
                    {u.banned && <span className="tag-pill danger">Banned</span>}
                  </div>
                  {u.role !== 'owner' && (
                    <button
                      type="button"
                      className={`btn btn-sm ${u.banned ? 'btn-secondary' : 'btn-danger-soft'}`}
                      onClick={() => onToggleBanUser(u.id)}
                    >
                      {u.banned ? 'Unban' : 'Ban'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2 className="panel-title">Global Lounge Rules</h2>
            <textarea
              className="textarea"
              rows={5}
              value={rulesDraft}
              onChange={(e) => setRulesDraft(e.target.value)}
            />
            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onUpdateLoungeRules(rulesDraft)}
              >
                <Check size={14} /> Update Lounge Rules
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
