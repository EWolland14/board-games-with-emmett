import { useState } from 'react';
import {
  BookOpen,
  Check,
  Edit3,
  ExternalLink,
  Play,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { Game, ResourceLink } from '../types/models';
import {
  extractYouTubeId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnail,
} from '../utils/textSafety';

interface RulesVideoSectionProps {
  game: Game;
  canEdit: boolean;
  onUpdateGame: (updated: Game) => void;
}

const PRESET_LABELS = ['Tutorial', 'Gameplay', 'Rulebook', 'Review', 'FAQ'];

export function RulesVideoSection({
  game,
  canEdit,
  onUpdateGame,
}: RulesVideoSectionProps) {
  const [editingNotes, setEditingNotes] = useState(false);
  const [teachDraft, setTeachDraft] = useState(game.teachInFiveMinutes);
  const [qrDraft, setQrDraft] = useState(game.quickReference);

  const [addingLink, setAddingLink] = useState(false);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('Tutorial');
  const [customLabel, setCustomLabel] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const [playingVideoIds, setPlayingVideoIds] = useState<Record<string, boolean>>({});

  const startEditNotes = () => {
    setTeachDraft(game.teachInFiveMinutes);
    setQrDraft({ ...game.quickReference });
    setEditingNotes(true);
  };

  const saveNotes = () => {
    onUpdateGame({
      ...game,
      teachInFiveMinutes: teachDraft.trim(),
      quickReference: {
        setupSteps: qrDraft.setupSteps.trim(),
        turnStructure: qrDraft.turnStructure.trim(),
        scoring: qrDraft.scoring.trim(),
        commonRuleQuestions: qrDraft.commonRuleQuestions.trim(),
      },
      updatedAt: new Date().toISOString(),
    });
    setEditingNotes(false);
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    const url = linkUrl.trim();
    const title = linkTitle.trim();
    const finalLabel = linkLabel === '__custom__' ? customLabel.trim() || 'Resource' : linkLabel;

    if (!/^https?:\/\//i.test(url)) {
      setLinkError('Please enter a valid http:// or https:// URL.');
      return;
    }

    const ytId = extractYouTubeId(url);
    const newLink: ResourceLink = {
      id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url,
      title: title || (ytId ? 'YouTube Video' : url),
      label: finalLabel,
      thumbnailUrl: ytId ? getYouTubeThumbnail(ytId) : undefined,
    };

    onUpdateGame({
      ...game,
      rulesLinks: [...game.rulesLinks, newLink],
      updatedAt: new Date().toISOString(),
    });

    setLinkTitle('');
    setLinkUrl('');
    setCustomLabel('');
    setLinkError(null);
    setAddingLink(false);
  };

  const removeLink = (id: string) => {
    onUpdateGame({
      ...game,
      rulesLinks: game.rulesLinks.filter((l) => l.id !== id),
      updatedAt: new Date().toISOString(),
    });
  };

  const youtubeLinks = game.rulesLinks.filter((l) => Boolean(extractYouTubeId(l.url)));
  const docLinks = game.rulesLinks.filter((l) => !extractYouTubeId(l.url));

  return (
    <section className="panel">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 14,
          flexWrap: 'wrap',
        }}
      >
        <h2 className="panel-title" style={{ margin: 0 }}>
          <BookOpen size={17} color="var(--accent-primary)" />
          Rules, Quick Reference & Videos
        </h2>
        {canEdit && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setAddingLink((v) => !v)}
            >
              <Plus size={14} />
              Add Link / Video
            </button>
            {!editingNotes && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={startEditNotes}
              >
                <Edit3 size={14} />
                Edit Teach Notes
              </button>
            )}
          </div>
        )}
      </div>

      {/* ADD RESOURCE LINK FORM */}
      {addingLink && canEdit && (
        <form
          onSubmit={handleAddLink}
          style={{
            padding: 14,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-inset)',
            border: '1px solid var(--border-subtle)',
            marginBottom: 16,
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label className="field-label">URL (PDF, Rulebook, or YouTube) *</label>
              <input
                className="input"
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                required
              />
            </div>
            <div className="field">
              <label className="field-label">Title</label>
              <input
                className="input"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="e.g. Watch It Played — How to Play"
              />
            </div>
            <div className="field">
              <label className="field-label">Label</label>
              <select
                className="select"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
              >
                {PRESET_LABELS.map((lbl) => (
                  <option key={lbl} value={lbl}>
                    {lbl}
                  </option>
                ))}
                <option value="__custom__">Custom label…</option>
              </select>
            </div>
            {linkLabel === '__custom__' && (
              <div className="field">
                <label className="field-label">Custom Label</label>
                <input
                  className="input"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="e.g. Solo Rules, Errata"
                />
              </div>
            )}
          </div>
          {linkError && (
            <div className="field-error" style={{ marginTop: 8 }}>
              {linkError}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setAddingLink(false)}
            >
              <X size={14} /> Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              <Check size={14} /> Save Resource
            </button>
          </div>
        </form>
      )}

      {/* INLINE YOUTUBE VIDEO EMBEDS */}
      {youtubeLinks.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <div
            style={{
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              marginBottom: 10,
            }}
          >
            <Video size={14} />
            Tutorial &amp; Gameplay Videos ({youtubeLinks.length})
          </div>
          <div className="video-grid">
            {youtubeLinks.map((link) => {
              const ytId = extractYouTubeId(link.url)!;
              const isPlaying = Boolean(playingVideoIds[link.id]);
              return (
                <div key={link.id} className="video-card">
                  <div className="video-frame">
                    {isPlaying ? (
                      <iframe
                        src={`${getYouTubeEmbedUrl(ytId)}?autoplay=1`}
                        title={link.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <button
                        type="button"
                        className="video-poster-btn"
                        onClick={() =>
                          setPlayingVideoIds((p) => ({ ...p, [link.id]: true }))
                        }
                        aria-label={`Play ${link.title}`}
                      >
                        <img
                          src={link.thumbnailUrl || getYouTubeThumbnail(ytId)}
                          alt={link.title}
                          loading="lazy"
                        />
                        <span className="video-play-pill">
                          <Play size={20} fill="currentColor" />
                        </span>
                      </button>
                    )}
                  </div>
                  <div className="video-card-footer">
                    <div style={{ minWidth: 0 }}>
                      <span
                        className={`tag-pill ${
                          link.label.toLowerCase() === 'tutorial' ? 'accent' : 'amber'
                        }`}
                        style={{ marginRight: 6 }}
                      >
                        {link.label}
                      </span>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: 13, fontWeight: 600 }}
                      >
                        {link.title}
                      </a>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => removeLink(link.id)}
                        aria-label="Remove video"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* HOW TO TEACH IN 5 MINUTES + QUICK REFERENCE */}
      {editingNotes ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            padding: 14,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-inset)',
            marginBottom: 16,
          }}
        >
          <div className="field">
            <label className="field-label">How to Teach It in 5 Minutes</label>
            <textarea
              className="textarea"
              rows={3}
              value={teachDraft}
              onChange={(e) => setTeachDraft(e.target.value)}
              placeholder="High-level pitch, core loop, and how you win..."
            />
          </div>
          <div className="form-grid">
            <div className="field">
              <label className="field-label">Setup Steps</label>
              <textarea
                className="textarea"
                rows={2}
                value={qrDraft.setupSteps}
                onChange={(e) =>
                  setQrDraft((p) => ({ ...p, setupSteps: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label className="field-label">Turn Structure</label>
              <textarea
                className="textarea"
                rows={2}
                value={qrDraft.turnStructure}
                onChange={(e) =>
                  setQrDraft((p) => ({ ...p, turnStructure: e.target.value }))
                }
              />
            </div>
            <div className="field">
              <label className="field-label">Scoring</label>
              <textarea
                className="textarea"
                rows={2}
                value={qrDraft.scoring}
                onChange={(e) => setQrDraft((p) => ({ ...p, scoring: e.target.value }))}
              />
            </div>
            <div className="field">
              <label className="field-label">Common Rule Questions / Gotchas</label>
              <textarea
                className="textarea"
                rows={2}
                value={qrDraft.commonRuleQuestions}
                onChange={(e) =>
                  setQrDraft((p) => ({ ...p, commonRuleQuestions: e.target.value }))
                }
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditingNotes(false)}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={saveNotes}>
              <Check size={14} /> Save Rules Notes
            </button>
          </div>
        </div>
      ) : (
        <>
          {game.teachInFiveMinutes && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-primary-soft)',
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: 'var(--accent-primary)',
                  marginBottom: 4,
                }}
              >
                How to teach in 5 minutes
              </div>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)' }}>
                {game.teachInFiveMinutes}
              </p>
            </div>
          )}

          {(game.quickReference.setupSteps ||
            game.quickReference.turnStructure ||
            game.quickReference.scoring ||
            game.quickReference.commonRuleQuestions) && (
            <div className="quick-ref-grid" style={{ marginBottom: 16 }}>
              {game.quickReference.setupSteps && (
                <div className="quick-ref-card">
                  <h4>Setup Steps</h4>
                  <p>{game.quickReference.setupSteps}</p>
                </div>
              )}
              {game.quickReference.turnStructure && (
                <div className="quick-ref-card">
                  <h4>Turn Structure</h4>
                  <p>{game.quickReference.turnStructure}</p>
                </div>
              )}
              {game.quickReference.scoring && (
                <div className="quick-ref-card">
                  <h4>Scoring</h4>
                  <p>{game.quickReference.scoring}</p>
                </div>
              )}
              {game.quickReference.commonRuleQuestions && (
                <div className="quick-ref-card">
                  <h4>Common Rule Gotchas</h4>
                  <p>{game.quickReference.commonRuleQuestions}</p>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* NON-YOUTUBE RULEBOOKS & DOC LINKS */}
      {docLinks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
          {docLinks.map((link) => (
            <div key={link.id} className="resource-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <span className="tag-pill accent">{link.label}</span>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    fontWeight: 600,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  {link.title}
                  <ExternalLink size={12} />
                </a>
              </div>
              {canEdit && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => removeLink(link.id)}
                  aria-label={`Remove ${link.title}`}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {!game.teachInFiveMinutes &&
        !game.quickReference.setupSteps &&
        game.rulesLinks.length === 0 && (
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
            No rulebooks, quick-reference notes, or video tutorials added yet.
          </p>
        )}
    </section>
  );
}
