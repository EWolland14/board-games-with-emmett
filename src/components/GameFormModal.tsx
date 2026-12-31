import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Link as LinkIcon,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  Game,
  GameCondition,
  OwnershipStatus,
  Player,
} from '../types/models';
import { validateGame, type ValidationErrors } from '../utils/validation';
import {
  deleteCoverRecord,
  fetchAndCacheCoverUrl,
  saveCoverBlob,
} from '../storage/imageStore';
import {
  fetchBggGameById,
  fetchCoverForGame,
  searchBggByTitle,
  type BggSearchCandidate,
} from '../services/bggService';
import { CoverArt } from './CoverArt';

interface GameFormModalProps {
  open: boolean;
  initialGame: Game | null;
  defaultStatus?: OwnershipStatus;
  allGames: Game[];
  players: Player[];
  savedLocations: string[];
  savedTags: string[];
  existingThumbSrc?: string;
  onSave: (game: Game, updatedThumbUrl?: string | null) => void;
  onClose: () => void;
}

type FormTab = 'basics' | 'play' | 'shelf' | 'ratings' | 'cover';

const CONDITIONS: GameCondition[] = ['Mint', 'Like New', 'Good', 'Fair', 'Worn', 'Unopened'];

const SUGGESTED_MECHANICS = [
  'Deck Building',
  'Worker Placement',
  'Engine Building',
  'Co-op',
  'Trick-Taking',
  'Tile Placement',
  'Open Drafting',
  'Hand Management',
  'Area Control',
  'Bluffing',
  'Party',
  'Set Collection',
  'Push Your Luck',
  'Network Building',
  'Economic',
];

function createBlankGame(defaultStatus: OwnershipStatus = 'owned'): Game {
  const now = new Date().toISOString();
  const id = `game-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    title: '',
    publisher: '',
    designers: [],
    yearPublished: null,
    shortDescription: '',
    notes: '',
    isExpansion: false,
    baseGameId: null,
    minPlayers: 2,
    maxPlayers: 4,
    bestPlayerCounts: [],
    boxMinAge: 10,
    recommendedAge: null,
    playtimeMinutes: 45,
    playtimeScalesWithPlayers: true,
    playtimeNotes: '',
    complexity: 2.5,
    isCooperative: false,
    mechanics: [],
    themes: [],
    customTags: [],
    status: defaultStatus,
    purchaseDate: defaultStatus === 'owned' ? new Date().toISOString().slice(0, 10) : null,
    pricePaid: null,
    whereBought: '',
    isGift: false,
    condition: defaultStatus === 'wishlist' ? 'Unopened' : 'Like New',
    missingPieces: false,
    missingPiecesNotes: '',
    location: defaultStatus === 'wishlist' ? 'Wishlist' : '',
    myRating: null,
    shortReview: '',
    playerRatings: {},
    bggId: null,
    bggRating: null,
    bggRank: null,
    publisherUrl: '',
    cover: {
      source: 'placeholder',
      sourceUrl: null,
      fetchedAt: null,
      hasLocalImage: false,
    },
    rulesLinks: [],
    teachInFiveMinutes: '',
    quickReference: {
      setupSteps: '',
      turnStructure: '',
      scoring: '',
      commonRuleQuestions: '',
    },
    customSummary: '',
    createdAt: now,
    updatedAt: now,
  };
}

function splitCommaList(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseOptionalInt(raw: string): number | null {
  if (!raw.trim()) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function parseOptionalFloat(raw: string): number | null {
  if (!raw.trim()) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function GameFormModal({
  open,
  initialGame,
  defaultStatus = 'owned',
  allGames,
  players,
  savedLocations,
  savedTags,
  existingThumbSrc,
  onSave,
  onClose,
}: GameFormModalProps) {
  const [tab, setTab] = useState<FormTab>('basics');
  const [draft, setDraft] = useState<Game>(() =>
    initialGame ? structuredClone(initialGame) : createBlankGame(defaultStatus)
  );
  const [designersText, setDesignersText] = useState('');
  const [mechanicsText, setMechanicsText] = useState('');
  const [themesText, setThemesText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverMessage, setCoverMessage] = useState<string | null>(null);
  const [previewThumb, setPreviewThumb] = useState<string | undefined>(existingThumbSrc);
  const [coverChanged, setCoverChanged] = useState(false);
  const [submittedOnce, setSubmittedOnce] = useState(false);

  // BGG lookup & explicit match picker state
  const [bggBusy, setBggBusy] = useState(false);
  const [bggStatus, setBggStatus] = useState<string | null>(null);
  const [bggCandidates, setBggCandidates] = useState<BggSearchCandidate[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const base = initialGame ? structuredClone(initialGame) : createBlankGame(defaultStatus);
    setDraft(base);
    setDesignersText(base.designers.join(', '));
    setMechanicsText(base.mechanics.join(', '));
    setThemesText(base.themes.join(', '));
    setTagsText(base.customTags.join(', '));
    setCoverUrlInput(base.cover.sourceUrl ?? '');
    setPreviewThumb(existingThumbSrc);
    setCoverChanged(false);
    setCoverMessage(null);
    setBggStatus(null);
    setBggCandidates([]);
    setSubmittedOnce(false);
    setTab('basics');
  }, [open, initialGame, defaultStatus, existingThumbSrc]);

  const baseGameCandidates = useMemo(
    () =>
      allGames
        .filter((g) => !g.isExpansion && g.id !== draft.id)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [allGames, draft.id]
  );

  const errors: ValidationErrors = useMemo(() => validateGame(draft), [draft]);
  const hasErrors = Object.keys(errors).length > 0;

  const tabErrors = useMemo(() => {
    const map: Record<FormTab, boolean> = {
      basics: Boolean(errors.title || errors.yearPublished || errors.baseGameId),
      play: Boolean(
        errors.minPlayers ||
          errors.maxPlayers ||
          errors.bestPlayerCounts ||
          errors.playtimeMinutes ||
          errors.boxMinAge ||
          errors.recommendedAge ||
          errors.complexity
      ),
      shelf: Boolean(errors.pricePaid || errors.purchaseDate),
      ratings: Boolean(
        errors.myRating ||
          errors.bggId ||
          errors.bggRating ||
          errors.bggRank ||
          errors.publisherUrl ||
          Object.keys(errors).some((k) => k.startsWith('playerRating_'))
      ),
      cover: Boolean(errors.coverUrl),
    };
    return map;
  }, [errors]);

  if (!open) return null;

  const updateDraft = <K extends keyof Game>(key: K, value: Game[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const toggleBestPlayer = (count: number) => {
    setDraft((prev) => {
      const exists = prev.bestPlayerCounts.includes(count);
      const next = exists
        ? prev.bestPlayerCounts.filter((c) => c !== count)
        : [...prev.bestPlayerCounts, count].sort((a, b) => a - b);
      return { ...prev, bestPlayerCounts: next };
    });
  };

  const toggleChipInCommaList = (
    currentText: string,
    setter: (v: string) => void,
    draftKey: 'mechanics' | 'customTags',
    item: string
  ) => {
    const items = splitCommaList(currentText);
    const exists = items.some((x) => x.toLowerCase() === item.toLowerCase());
    const next = exists
      ? items.filter((x) => x.toLowerCase() !== item.toLowerCase())
      : [...items, item];
    setter(next.join(', '));
    updateDraft(draftKey, next);
  };

  const applyBggIdLookup = async (bggId: number) => {
    setBggBusy(true);
    setBggStatus(`Fetching BGG #${bggId}…`);
    try {
      const info = await fetchBggGameById(bggId);
      setDraft((prev) => {
        const next: Game = {
          ...prev,
          bggId: info.bggId,
          title: prev.title.trim() || info.title,
          yearPublished: prev.yearPublished ?? info.yearPublished,
          publisher: prev.publisher.trim() || info.publishers[0] || prev.publisher,
          designers: prev.designers.length > 0 ? prev.designers : info.designers,
          minPlayers: info.minPlayers ?? prev.minPlayers,
          maxPlayers: info.maxPlayers ?? prev.maxPlayers,
          playtimeMinutes: info.playtimeMinutes ?? prev.playtimeMinutes,
          boxMinAge: info.boxMinAge ?? prev.boxMinAge,
          complexity: info.complexity ?? prev.complexity,
          bggRating: info.bggRating ?? prev.bggRating,
          bggRank: info.bggRank ?? prev.bggRank,
          shortDescription: prev.shortDescription.trim() || info.description,
          mechanics: prev.mechanics.length > 0 ? prev.mechanics : info.mechanics,
        };
        return next;
      });
      if (!designersText.trim() && info.designers.length > 0) {
        setDesignersText(info.designers.join(', '));
      }
      if (!mechanicsText.trim() && info.mechanics.length > 0) {
        setMechanicsText(info.mechanics.join(', '));
      }
      setBggCandidates([]);

      // Also fetch & cache BGG cover if user hasn't uploaded a custom photo
      if (draft.cover.source !== 'upload' && (info.imageUrl || info.thumbnailUrl)) {
        const imgUrl = info.imageUrl || info.thumbnailUrl!;
        try {
          const rec = await fetchAndCacheCoverUrl(draft.id, imgUrl);
          setPreviewThumb(rec.thumbDataUrl);
          setCoverChanged(true);
          setDraft((prev) => ({
            ...prev,
            cover: {
              ...prev.cover,
              source: 'bgg',
              sourceUrl: imgUrl,
              fetchedAt: rec.updatedAt,
              hasLocalImage: true,
            },
          }));
          setBggStatus(`Loaded BGG #${info.bggId} ("${info.title}") + cached cover offline.`);
        } catch {
          setBggStatus(`Loaded BGG #${info.bggId} ("${info.title}"). Cover download skipped.`);
        }
      } else {
        setBggStatus(`Loaded BGG #${info.bggId} ("${info.title}").`);
      }
    } catch (err) {
      setBggStatus(
        err instanceof Error ? err.message : 'BGG lookup failed — you can still enter fields manually.'
      );
    } finally {
      setBggBusy(false);
    }
  };

  const handleSearchBggTitle = async () => {
    if (!draft.title.trim()) {
      setBggStatus('Enter a title first to search BoardGameGeek.');
      return;
    }
    setBggBusy(true);
    setBggStatus(`Searching BGG for "${draft.title.trim()}"…`);
    setBggCandidates([]);
    try {
      const results = await searchBggByTitle(draft.title, draft.yearPublished);
      if (results.length === 0) {
        setBggStatus('No matching BGG games found.');
      } else {
        setBggCandidates(results);
        setBggStatus('Pick the exact match below (we never auto-pick without your confirmation):');
      }
    } catch (err) {
      setBggStatus(err instanceof Error ? err.message : 'BGG search failed.');
    } finally {
      setBggBusy(false);
    }
  };

  const handleAutoFetchCover = async () => {
    setCoverBusy(true);
    setCoverMessage('Checking BGG and publisher page…');
    const result = await fetchCoverForGame(draft, { force: true });
    if (result.ok && result.thumbDataUrl && result.source) {
      setPreviewThumb(result.thumbDataUrl);
      setCoverChanged(true);
      setDraft((prev) => ({
        ...prev,
        cover: {
          ...prev.cover,
          source: result.source!,
          sourceUrl: result.sourceUrl ?? null,
          fetchedAt: result.fetchedAt ?? new Date().toISOString(),
          hasLocalImage: true,
        },
      }));
      setCoverMessage(`Fetched from ${result.source.toUpperCase()} and cached locally.`);
    } else {
      setCoverMessage(result.reason ?? 'Could not fetch cover automatically.');
    }
    setCoverBusy(false);
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCoverMessage('Please choose an image file (PNG, JPG, WebP, etc.).');
      return;
    }
    setCoverBusy(true);
    setCoverMessage(null);
    try {
      const record = await saveCoverBlob(draft.id, file);
      setPreviewThumb(record.thumbDataUrl);
      setCoverChanged(true);
      setDraft((prev) => ({
        ...prev,
        cover: {
          ...prev.cover,
          source: 'upload',
          sourceUrl: null,
          fetchedAt: record.updatedAt,
          hasLocalImage: true,
        },
      }));
      setCoverUrlInput('');
      setCoverMessage('Image uploaded, resized, and cached locally for offline use.');
    } catch (err) {
      setCoverMessage(err instanceof Error ? err.message : 'Failed to process uploaded image.');
    } finally {
      setCoverBusy(false);
    }
  };

  const handleFetchCoverUrl = async () => {
    const url = coverUrlInput.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      setCoverMessage('Enter a valid http:// or https:// image URL.');
      return;
    }
    setCoverBusy(true);
    setCoverMessage(null);
    try {
      const record = await fetchAndCacheCoverUrl(draft.id, url);
      setPreviewThumb(record.thumbDataUrl);
      setCoverChanged(true);
      setDraft((prev) => ({
        ...prev,
        cover: {
          ...prev.cover,
          source: 'url',
          sourceUrl: url,
          fetchedAt: record.updatedAt,
          hasLocalImage: true,
        },
      }));
      setCoverMessage('Cover downloaded and cached locally for offline viewing.');
    } catch {
      setPreviewThumb(url);
      setCoverChanged(true);
      setDraft((prev) => ({
        ...prev,
        cover: {
          ...prev.cover,
          source: 'url',
          sourceUrl: url,
          fetchedAt: new Date().toISOString(),
          hasLocalImage: false,
        },
      }));
      setCoverMessage(
        'Saved remote image URL (could not cache a local copy — may require internet to display).'
      );
    } finally {
      setCoverBusy(false);
    }
  };

  const handleResetPlaceholder = async () => {
    setCoverBusy(true);
    await deleteCoverRecord(draft.id);
    setPreviewThumb(undefined);
    setCoverChanged(true);
    setCoverUrlInput('');
    setDraft((prev) => ({
      ...prev,
      cover: {
        ...prev.cover,
        source: 'placeholder',
        sourceUrl: null,
        fetchedAt: null,
        hasLocalImage: false,
      },
    }));
    setCoverMessage('Reset to title placeholder.');
    setCoverBusy(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedOnce(true);

    const normalized: Game = {
      ...draft,
      title: draft.title.trim(),
      publisher: draft.publisher.trim(),
      designers: splitCommaList(designersText),
      mechanics: splitCommaList(mechanicsText),
      themes: splitCommaList(themesText),
      customTags: splitCommaList(tagsText),
      shortDescription: draft.shortDescription.trim(),
      notes: draft.notes.trim(),
      whereBought: draft.whereBought.trim(),
      location: draft.location.trim(),
      missingPiecesNotes: draft.missingPieces ? draft.missingPiecesNotes.trim() : '',
      shortReview: draft.shortReview.trim(),
      publisherUrl: draft.publisherUrl.trim(),
      baseGameId: draft.isExpansion ? draft.baseGameId : null,
      bestPlayerCounts: draft.bestPlayerCounts.filter(
        (n) => n >= draft.minPlayers && n <= draft.maxPlayers
      ),
      updatedAt: new Date().toISOString(),
    };

    const finalErrors = validateGame(normalized);
    if (Object.keys(finalErrors).length > 0) {
      const orderedTabs: FormTab[] = ['basics', 'play', 'shelf', 'ratings', 'cover'];
      const firstBadTab = orderedTabs.find((t) => {
        if (t === 'basics')
          return Boolean(finalErrors.title || finalErrors.yearPublished || finalErrors.baseGameId);
        if (t === 'play')
          return Boolean(
            finalErrors.minPlayers ||
              finalErrors.maxPlayers ||
              finalErrors.bestPlayerCounts ||
              finalErrors.playtimeMinutes ||
              finalErrors.boxMinAge ||
              finalErrors.recommendedAge ||
              finalErrors.complexity
          );
        if (t === 'shelf') return Boolean(finalErrors.pricePaid || finalErrors.purchaseDate);
        if (t === 'ratings')
          return Boolean(
            finalErrors.myRating ||
              finalErrors.bggId ||
              finalErrors.bggRating ||
              finalErrors.bggRank ||
              finalErrors.publisherUrl
          );
        return Boolean(finalErrors.coverUrl);
      });
      if (firstBadTab) setTab(firstBadTab);
      return;
    }

    onSave(normalized, coverChanged ? previewThumb ?? null : undefined);
  };

  const playerCountRange: number[] = [];
  if (
    Number.isInteger(draft.minPlayers) &&
    Number.isInteger(draft.maxPlayers) &&
    draft.minPlayers >= 1 &&
    draft.maxPlayers >= draft.minPlayers &&
    draft.maxPlayers - draft.minPlayers <= 14
  ) {
    for (let i = draft.minPlayers; i <= draft.maxPlayers; i++) {
      playerCountRange.push(i);
    }
  }

  const otherPlayers = players.filter((p) => !p.isSelf);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <form
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="modal-header">
          <h2>{initialGame ? `Edit ${initialGame.title}` : 'Add Game to Shelf'}</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          {(
            [
              ['basics', 'Basics & BGG'],
              ['play', 'Players & Tags'],
              ['shelf', 'Shelf & Purchase'],
              ['ratings', 'Ratings & Links'],
              ['cover', 'Cover Art'],
            ] as [FormTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`modal-tab${tab === id ? ' active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
              {submittedOnce && tabErrors[id] && <span className="tab-error-dot" />}
            </button>
          ))}
        </div>

        <div className="modal-body">
          {/* TAB 1: BASICS & BGG AUTO-IMPORT */}
          {tab === 'basics' && (
            <div className="form-grid">
              {/* BGG Quick Lookup Strip */}
              <div
                className="field full"
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-inset)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <span className="field-label" style={{ margin: 0 }}>
                    <Sparkles size={13} color="var(--accent-amber)" />
                    BoardGameGeek Auto-Fill (Online)
                  </span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={bggBusy || !draft.title.trim()}
                      onClick={handleSearchBggTitle}
                    >
                      <Search size={13} />
                      Search BGG by Title
                    </button>
                    {draft.bggId && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={bggBusy}
                        onClick={() => applyBggIdLookup(draft.bggId!)}
                      >
                        <RefreshCw size={13} />
                        Import BGG #{draft.bggId}
                      </button>
                    )}
                  </div>
                </div>
                {bggStatus && (
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 8 }}>
                    {bggStatus}
                  </div>
                )}
                {bggCandidates.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                      gap: 8,
                      marginTop: 10,
                    }}
                  >
                    {bggCandidates.map((cand) => (
                      <button
                        key={cand.bggId}
                        type="button"
                        className="linked-card"
                        style={{ textAlign: 'left', width: '100%' }}
                        onClick={() => applyBggIdLookup(cand.bggId)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                          {cand.thumbnailUrl ? (
                            <img
                              src={`/api/proxy?url=${encodeURIComponent(cand.thumbnailUrl)}`}
                              alt={cand.title}
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 6,
                                objectFit: 'cover',
                                flexShrink: 0,
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 6,
                                background: 'var(--bg-hover)',
                                flexShrink: 0,
                              }}
                            />
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: 13,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {cand.title}
                            </div>
                            <div className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {cand.yearPublished ?? '—'} · #{cand.bggId}
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="field full">
                <label className="field-label" htmlFor="game-title">
                  Title *
                </label>
                <input
                  id="game-title"
                  className={`input${submittedOnce && errors.title ? ' has-error' : ''}`}
                  value={draft.title}
                  onChange={(e) => updateDraft('title', e.target.value)}
                  placeholder="e.g. Terraforming Mars"
                  autoFocus
                />
                {submittedOnce && errors.title && (
                  <span className="field-error">{errors.title}</span>
                )}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="game-publisher">
                  Publisher
                </label>
                <input
                  id="game-publisher"
                  className="input"
                  value={draft.publisher}
                  onChange={(e) => updateDraft('publisher', e.target.value)}
                  placeholder="e.g. Stonemaier Games"
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="game-year">
                  Year Published
                </label>
                <input
                  id="game-year"
                  type="number"
                  className={`input${errors.yearPublished ? ' has-error' : ''}`}
                  value={draft.yearPublished ?? ''}
                  onChange={(e) =>
                    updateDraft('yearPublished', parseOptionalInt(e.target.value))
                  }
                  placeholder="e.g. 2021"
                />
                {errors.yearPublished && (
                  <span className="field-error">{errors.yearPublished}</span>
                )}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="game-designers">
                  Designer(s)
                  <span className="field-hint">comma-separated</span>
                </label>
                <input
                  id="game-designers"
                  className="input"
                  value={designersText}
                  onChange={(e) => {
                    setDesignersText(e.target.value);
                    updateDraft('designers', splitCommaList(e.target.value));
                  }}
                  placeholder="e.g. Antoine Bauza, Bruno Cathala"
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="game-status">
                  Collection Status
                </label>
                <select
                  id="game-status"
                  className="select"
                  value={draft.status}
                  onChange={(e) =>
                    updateDraft('status', e.target.value as OwnershipStatus)
                  }
                >
                  <option value="owned">Owned</option>
                  <option value="wishlist">Wishlist</option>
                  <option value="previously_owned">Previously Owned</option>
                </select>
              </div>

              <div className="field">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={draft.isExpansion}
                    onChange={(e) => updateDraft('isExpansion', e.target.checked)}
                  />
                  <span>This item is an expansion</span>
                </label>
              </div>

              {draft.isExpansion && (
                <div className="field">
                  <label className="field-label" htmlFor="game-base">
                    Base Game
                  </label>
                  <select
                    id="game-base"
                    className={`select${errors.baseGameId ? ' has-error' : ''}`}
                    value={draft.baseGameId ?? ''}
                    onChange={(e) => updateDraft('baseGameId', e.target.value || null)}
                  >
                    <option value="">— Select base game —</option>
                    {baseGameCandidates.map((bg) => (
                      <option key={bg.id} value={bg.id}>
                        {bg.title}
                      </option>
                    ))}
                  </select>
                  {errors.baseGameId && (
                    <span className="field-error">{errors.baseGameId}</span>
                  )}
                </div>
              )}

              <div className="field full">
                <label className="field-label" htmlFor="game-short-desc">
                  Short Description
                  <span className="field-hint">1–3 sentences shown on shelf cards</span>
                </label>
                <textarea
                  id="game-short-desc"
                  className="textarea"
                  rows={2}
                  value={draft.shortDescription}
                  onChange={(e) => updateDraft('shortDescription', e.target.value)}
                  placeholder="Quick pitch for what the game feels like to play..."
                />
              </div>

              <div className="field full">
                <label className="field-label" htmlFor="game-notes">
                  Longer Notes
                </label>
                <textarea
                  id="game-notes"
                  className="textarea"
                  rows={3}
                  value={draft.notes}
                  onChange={(e) => updateDraft('notes', e.target.value)}
                  placeholder="Sleeving notes, favorite player counts, storage organizers, memories..."
                />
              </div>
            </div>
          )}

          {/* TAB 2: PLAYERS, TIME & TAGS */}
          {tab === 'play' && (
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="min-players">
                  Min Players *
                </label>
                <input
                  id="min-players"
                  type="number"
                  min={1}
                  className={`input${errors.minPlayers ? ' has-error' : ''}`}
                  value={draft.minPlayers}
                  onChange={(e) =>
                    updateDraft('minPlayers', Math.max(1, Number(e.target.value) || 1))
                  }
                />
                {errors.minPlayers && <span className="field-error">{errors.minPlayers}</span>}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="max-players">
                  Max Players *
                </label>
                <input
                  id="max-players"
                  type="number"
                  min={1}
                  className={`input${errors.maxPlayers ? ' has-error' : ''}`}
                  value={draft.maxPlayers}
                  onChange={(e) =>
                    updateDraft('maxPlayers', Math.max(1, Number(e.target.value) || 1))
                  }
                />
                {errors.maxPlayers && <span className="field-error">{errors.maxPlayers}</span>}
              </div>

              {playerCountRange.length > 0 && (
                <div className="field full">
                  <span className="field-label">
                    Best At Player Count(s)
                    <span className="field-hint">click to toggle</span>
                  </span>
                  <div className="pill-selector">
                    {playerCountRange.map((count) => {
                      const active = draft.bestPlayerCounts.includes(count);
                      return (
                        <button
                          key={count}
                          type="button"
                          className={`pill-option${active ? ' selected' : ''}`}
                          onClick={() => toggleBestPlayer(count)}
                        >
                          {count} {count === 1 ? 'player' : 'players'}
                        </button>
                      );
                    })}
                  </div>
                  {errors.bestPlayerCounts && (
                    <span className="field-error">{errors.bestPlayerCounts}</span>
                  )}
                </div>
              )}

              <div className="field">
                <label className="field-label" htmlFor="playtime">
                  Typical Playtime (min) *
                </label>
                <input
                  id="playtime"
                  type="number"
                  min={1}
                  className={`input${errors.playtimeMinutes ? ' has-error' : ''}`}
                  value={draft.playtimeMinutes}
                  onChange={(e) =>
                    updateDraft('playtimeMinutes', Math.max(1, Number(e.target.value) || 1))
                  }
                />
                {errors.playtimeMinutes && (
                  <span className="field-error">{errors.playtimeMinutes}</span>
                )}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="playtime-notes">
                  Playtime Scaling Notes
                </label>
                <input
                  id="playtime-notes"
                  className="input"
                  value={draft.playtimeNotes}
                  onChange={(e) => updateDraft('playtimeNotes', e.target.value)}
                  placeholder="e.g. 20 min per player"
                />
              </div>

              <div className="field">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={draft.playtimeScalesWithPlayers}
                    onChange={(e) =>
                      updateDraft('playtimeScalesWithPlayers', e.target.checked)
                    }
                  />
                  <span>Playtime changes with player count</span>
                </label>
              </div>

              <div className="field">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={draft.isCooperative}
                    onChange={(e) => updateDraft('isCooperative', e.target.checked)}
                  />
                  <span>Cooperative game (players win/lose together)</span>
                </label>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="box-age">
                  Minimum Age (Printed on Box)
                </label>
                <input
                  id="box-age"
                  type="number"
                  min={1}
                  max={99}
                  className={`input${errors.boxMinAge ? ' has-error' : ''}`}
                  value={draft.boxMinAge ?? ''}
                  onChange={(e) => updateDraft('boxMinAge', parseOptionalInt(e.target.value))}
                  placeholder="e.g. 10"
                />
                {errors.boxMinAge && <span className="field-error">{errors.boxMinAge}</span>}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="rec-age">
                  Recommended Age (Actual)
                </label>
                <input
                  id="rec-age"
                  type="number"
                  min={1}
                  max={99}
                  className={`input${errors.recommendedAge ? ' has-error' : ''}`}
                  value={draft.recommendedAge ?? ''}
                  onChange={(e) =>
                    updateDraft('recommendedAge', parseOptionalInt(e.target.value))
                  }
                  placeholder="e.g. 8"
                />
                {errors.recommendedAge && (
                  <span className="field-error">{errors.recommendedAge}</span>
                )}
              </div>

              <div className="field full">
                <label className="field-label" htmlFor="complexity">
                  Complexity / Weight (1.0 – 5.0)
                  <span className="font-mono" style={{ color: 'var(--accent-primary)' }}>
                    {draft.complexity !== null ? draft.complexity.toFixed(2) : 'Unrated'}
                  </span>
                </label>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <input
                    id="complexity"
                    type="range"
                    min={1}
                    max={5}
                    step={0.05}
                    style={{ flex: 1 }}
                    value={draft.complexity ?? 2.5}
                    onChange={(e) => updateDraft('complexity', Number(e.target.value))}
                  />
                  <input
                    type="number"
                    min={1}
                    max={5}
                    step={0.05}
                    className={`input${errors.complexity ? ' has-error' : ''}`}
                    style={{ width: 92 }}
                    value={draft.complexity ?? ''}
                    onChange={(e) =>
                      updateDraft('complexity', parseOptionalFloat(e.target.value))
                    }
                  />
                </div>
                {errors.complexity && <span className="field-error">{errors.complexity}</span>}
              </div>

              <div className="field full">
                <label className="field-label" htmlFor="mechanics">
                  Categories & Mechanics
                  <span className="field-hint">comma-separated or tap below</span>
                </label>
                <input
                  id="mechanics"
                  className="input"
                  value={mechanicsText}
                  onChange={(e) => {
                    setMechanicsText(e.target.value);
                    updateDraft('mechanics', splitCommaList(e.target.value));
                  }}
                  placeholder="Deck Building, Worker Placement, Co-op..."
                />
                <div className="pill-selector" style={{ marginTop: 6 }}>
                  {SUGGESTED_MECHANICS.map((m) => {
                    const active = draft.mechanics.some(
                      (x) => x.toLowerCase() === m.toLowerCase()
                    );
                    return (
                      <button
                        key={m}
                        type="button"
                        className={`pill-option${active ? ' selected' : ''}`}
                        onClick={() =>
                          toggleChipInCommaList(mechanicsText, setMechanicsText, 'mechanics', m)
                        }
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="themes">
                  Theme Tags
                  <span className="field-hint">comma-separated</span>
                </label>
                <input
                  id="themes"
                  className="input"
                  value={themesText}
                  onChange={(e) => {
                    setThemesText(e.target.value);
                    updateDraft('themes', splitCommaList(e.target.value));
                  }}
                  placeholder="Nature, Sci-Fi, Fantasy..."
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="custom-tags">
                  My Custom Tags
                  <span className="field-hint">comma-separated</span>
                </label>
                <input
                  id="custom-tags"
                  className="input"
                  value={tagsText}
                  onChange={(e) => {
                    setTagsText(e.target.value);
                    updateDraft('customTags', splitCommaList(e.target.value));
                  }}
                  placeholder="Date Night, Gateway, Sleeved..."
                />
              </div>

              {savedTags.length > 0 && (
                <div className="field full">
                  <span className="field-hint">Quick-pick saved tags:</span>
                  <div className="pill-selector">
                    {savedTags.map((t) => {
                      const active = draft.customTags.some(
                        (x) => x.toLowerCase() === t.toLowerCase()
                      );
                      return (
                        <button
                          key={t}
                          type="button"
                          className={`pill-option${active ? ' selected' : ''}`}
                          onClick={() =>
                            toggleChipInCommaList(tagsText, setTagsText, 'customTags', t)
                          }
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SHELF & PURCHASE */}
          {tab === 'shelf' && (
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="location">
                  Shelf / Room Location
                </label>
                <input
                  id="location"
                  list="shelf-locations-list"
                  className="input"
                  value={draft.location}
                  onChange={(e) => updateDraft('location', e.target.value)}
                  placeholder="e.g. Living Room Kallax · A1"
                />
                <datalist id="shelf-locations-list">
                  {savedLocations.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="condition">
                  Condition
                </label>
                <select
                  id="condition"
                  className="select"
                  value={draft.condition}
                  onChange={(e) => updateDraft('condition', e.target.value as GameCondition)}
                >
                  {CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="purchase-date">
                  Purchase / Acquired Date
                </label>
                <input
                  id="purchase-date"
                  type="date"
                  className={`input${errors.purchaseDate ? ' has-error' : ''}`}
                  value={draft.purchaseDate ?? ''}
                  onChange={(e) => updateDraft('purchaseDate', e.target.value || null)}
                />
                {errors.purchaseDate && (
                  <span className="field-error">{errors.purchaseDate}</span>
                )}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="price-paid">
                  Price Paid ($)
                </label>
                <input
                  id="price-paid"
                  type="number"
                  min={0}
                  step={0.01}
                  className={`input${errors.pricePaid ? ' has-error' : ''}`}
                  value={draft.pricePaid ?? ''}
                  onChange={(e) => updateDraft('pricePaid', parseOptionalFloat(e.target.value))}
                  placeholder="0.00"
                />
                {errors.pricePaid && <span className="field-error">{errors.pricePaid}</span>}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="where-bought">
                  Where Bought / From Whom
                </label>
                <input
                  id="where-bought"
                  className="input"
                  value={draft.whereBought}
                  onChange={(e) => updateDraft('whereBought', e.target.value)}
                  placeholder="Local Game Store, Target, Gift..."
                />
              </div>

              <div className="field" style={{ justifyContent: 'flex-end' }}>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={draft.isGift}
                    onChange={(e) => updateDraft('isGift', e.target.checked)}
                  />
                  <span>Received as a gift</span>
                </label>
              </div>

              <div className="field full">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={draft.missingPieces}
                    onChange={(e) => updateDraft('missingPieces', e.target.checked)}
                  />
                  <span>Missing any pieces or components</span>
                </label>
              </div>

              {draft.missingPieces && (
                <div className="field full">
                  <label className="field-label" htmlFor="missing-notes">
                    Missing Pieces Notes
                  </label>
                  <textarea
                    id="missing-notes"
                    className="textarea"
                    rows={2}
                    value={draft.missingPiecesNotes}
                    onChange={(e) => updateDraft('missingPiecesNotes', e.target.value)}
                    placeholder="Which pieces are missing or what workaround you use..."
                  />
                </div>
              )}
            </div>
          )}

          {/* TAB 4: RATINGS & BGG */}
          {tab === 'ratings' && (
            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="my-rating">
                  My Rating (1 – 10)
                </label>
                <input
                  id="my-rating"
                  type="number"
                  min={1}
                  max={10}
                  step={0.5}
                  className={`input${errors.myRating ? ' has-error' : ''}`}
                  value={draft.myRating ?? ''}
                  onChange={(e) => updateDraft('myRating', parseOptionalFloat(e.target.value))}
                  placeholder="e.g. 8.5"
                />
                {errors.myRating && <span className="field-error">{errors.myRating}</span>}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bgg-id">
                  BoardGameGeek (BGG) ID
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="bgg-id"
                    type="number"
                    min={1}
                    className={`input${errors.bggId ? ' has-error' : ''}`}
                    value={draft.bggId ?? ''}
                    onChange={(e) => updateDraft('bggId', parseOptionalInt(e.target.value))}
                    placeholder="e.g. 266192"
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={bggBusy || !draft.bggId}
                    onClick={() => draft.bggId && applyBggIdLookup(draft.bggId)}
                  >
                    Fetch
                  </button>
                </div>
                {errors.bggId && <span className="field-error">{errors.bggId}</span>}
              </div>

              <div className="field full">
                <label className="field-label" htmlFor="short-review">
                  My Short Review
                </label>
                <textarea
                  id="short-review"
                  className="textarea"
                  rows={2}
                  value={draft.shortReview}
                  onChange={(e) => updateDraft('shortReview', e.target.value)}
                  placeholder="What stands out about this game?"
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bgg-rating">
                  BGG Rating (0 – 10)
                </label>
                <input
                  id="bgg-rating"
                  type="number"
                  min={0}
                  max={10}
                  step={0.01}
                  className={`input${errors.bggRating ? ' has-error' : ''}`}
                  value={draft.bggRating ?? ''}
                  onChange={(e) => updateDraft('bggRating', parseOptionalFloat(e.target.value))}
                  placeholder="e.g. 8.05"
                />
                {errors.bggRating && <span className="field-error">{errors.bggRating}</span>}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="bgg-rank">
                  BGG Overall Rank
                </label>
                <input
                  id="bgg-rank"
                  type="number"
                  min={1}
                  className={`input${errors.bggRank ? ' has-error' : ''}`}
                  value={draft.bggRank ?? ''}
                  onChange={(e) => updateDraft('bggRank', parseOptionalInt(e.target.value))}
                  placeholder="e.g. 30"
                />
                {errors.bggRank && <span className="field-error">{errors.bggRank}</span>}
              </div>

              <div className="field full">
                <label className="field-label" htmlFor="publisher-url">
                  Publisher / Product Page URL
                  <span className="field-hint">fallback for cover lookup</span>
                </label>
                <input
                  id="publisher-url"
                  type="url"
                  className={`input${errors.publisherUrl ? ' has-error' : ''}`}
                  value={draft.publisherUrl}
                  onChange={(e) => updateDraft('publisherUrl', e.target.value)}
                  placeholder="https://..."
                />
                {errors.publisherUrl && (
                  <span className="field-error">{errors.publisherUrl}</span>
                )}
              </div>

              {otherPlayers.length > 0 && (
                <div className="field full">
                  <span className="field-label">
                    Local Group Players' Ratings (1 – 10, optional)
                    <span className="field-hint">
                      helps "What should I play tonight?" pick a crowd-pleaser
                    </span>
                  </span>
                  <div className="form-grid-3" style={{ marginTop: 4 }}>
                    {otherPlayers.map((p) => {
                      const val = draft.playerRatings[p.id];
                      const err = errors[`playerRating_${p.id}`];
                      return (
                        <div key={p.id} className="field">
                          <label className="field-label" htmlFor={`pr-${p.id}`} style={{ fontWeight: 500 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span
                                style={{
                                  width: 9,
                                  height: 9,
                                  borderRadius: '50%',
                                  background: p.color,
                                }}
                              />
                              {p.name}
                            </span>
                          </label>
                          <input
                            id={`pr-${p.id}`}
                            type="number"
                            min={1}
                            max={10}
                            step={0.5}
                            className={`input${err ? ' has-error' : ''}`}
                            value={val ?? ''}
                            onChange={(e) => {
                              const parsed = parseOptionalFloat(e.target.value);
                              setDraft((prev) => {
                                const next = { ...prev.playerRatings };
                                if (parsed === null) delete next[p.id];
                                else next[p.id] = parsed;
                                return { ...prev, playerRatings: next };
                              });
                            }}
                            placeholder="—"
                          />
                          {err && <span className="field-error">{err}</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: COVER ART */}
          {tab === 'cover' && (
            <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 22 }}>
              <div>
                <div className="detail-cover-frame">
                  <CoverArt game={draft} variant="thumb" thumbSrc={previewThumb} />
                </div>
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: 'var(--text-muted)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  <span>
                    Source:{' '}
                    <strong style={{ color: 'var(--text-primary)', textTransform: 'capitalize' }}>
                      {draft.cover.source}
                    </strong>
                  </span>
                  {draft.cover.fetchedAt && (
                    <span>Saved: {new Date(draft.cover.fetchedAt).toLocaleDateString()}</span>
                  )}
                  <span>
                    Offline copy: {draft.cover.hasLocalImage ? 'Cached in IndexedDB' : 'None'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="field">
                  <span className="field-label">
                    Upload Your Own Photo (Always Takes Priority)
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => handleFileUpload(e.target.files?.[0])}
                  />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={coverBusy}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={15} />
                      {coverBusy ? 'Processing…' : 'Upload Cover Image'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={coverBusy}
                      onClick={handleAutoFetchCover}
                    >
                      <RefreshCw size={15} />
                      Auto-Fetch (BGG / Publisher)
                    </button>
                    {draft.cover.source !== 'placeholder' && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={coverBusy}
                        onClick={handleResetPlaceholder}
                      >
                        <RotateCcw size={15} />
                        Placeholder
                      </button>
                    )}
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="cover-url-input">
                    Or Paste an Image URL (Downloaded & Cached Locally)
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      id="cover-url-input"
                      type="url"
                      className="input"
                      value={coverUrlInput}
                      onChange={(e) => setCoverUrlInput(e.target.value)}
                      placeholder="https://example.com/box-cover.jpg"
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={coverBusy || !coverUrlInput.trim()}
                      onClick={handleFetchCoverUrl}
                    >
                      <LinkIcon size={15} />
                      Fetch
                    </button>
                  </div>
                </div>

                {coverMessage && (
                  <div
                    style={{
                      padding: '9px 12px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <ImageIcon size={15} color="var(--accent-primary)" />
                    <span>{coverMessage}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <div
            style={{
              fontSize: 12.5,
              color: hasErrors && submittedOnce ? 'var(--accent-danger)' : 'var(--text-muted)',
            }}
          >
            {hasErrors && submittedOnce
              ? 'Please fix the highlighted validation errors before saving.'
              : 'Changes autosave locally immediately.'}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={coverBusy || bggBusy}>
              <Check size={16} />
              {initialGame ? 'Save Changes' : 'Add to Shelf'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
