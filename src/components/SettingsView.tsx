import { useState } from 'react';
import {
  MapPin,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import type { AppSettings, Player } from '../types/models';

interface SettingsViewProps {
  players: Player[];
  settings: AppSettings;
  onAddPlayer: (name: string, color: string) => void;
  onDeletePlayer: (player: Player) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRequestResetSampleData: () => void;
}

const PLAYER_COLORS = [
  '#2D5A43',
  '#B85D3B',
  '#3E5C76',
  '#8C5E8A',
  '#C87D28',
  '#9E3B4B',
  '#2B7A78',
  '#5D6D3A',
];

export function SettingsView({
  players,
  settings,
  onAddPlayer,
  onDeletePlayer,
  onUpdateSettings,
  onRequestResetSampleData,
}: SettingsViewProps) {
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerColor, setNewPlayerColor] = useState(PLAYER_COLORS[0]);
  const [newLocation, setNewLocation] = useState('');
  const [newTag, setNewTag] = useState('');

  const handleCreatePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlayerName.trim();
    if (!trimmed) return;
    onAddPlayer(trimmed, newPlayerColor);
    setNewPlayerName('');
    setNewPlayerColor(
      PLAYER_COLORS[(players.length + 1) % PLAYER_COLORS.length]
    );
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLocation.trim();
    if (!trimmed || settings.savedLocations.includes(trimmed)) return;
    onUpdateSettings({
      savedLocations: [...settings.savedLocations, trimmed],
    });
    setNewLocation('');
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTag.trim();
    if (!trimmed || settings.savedTags.includes(trimmed)) return;
    onUpdateSettings({
      savedTags: [...settings.savedTags, trimmed],
    });
    setNewTag('');
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Manage players, shelf locations, custom tags, appearance, and local storage.
          </p>
        </div>
      </header>

      <div className="detail-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* PLAYERS */}
          <section className="panel">
            <h2 className="panel-title">
              <Users size={17} color="var(--accent-primary)" />
              Saved Players ({players.length})
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Used for group ratings and quick-pick player rosters when logging plays.
            </p>

            <form
              onSubmit={handleCreatePlayer}
              style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}
            >
              <input
                className="input"
                style={{ flex: 1, minWidth: 160 }}
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                placeholder="Add player name…"
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {PLAYER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewPlayerColor(c)}
                    aria-label={`Color ${c}`}
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: '50%',
                      background: c,
                      border:
                        newPlayerColor === c
                          ? '2px solid var(--text-primary)'
                          : '2px solid transparent',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={14} />
                Add
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {players.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: '50%',
                        background: p.color,
                      }}
                    />
                    <span style={{ fontWeight: 600 }}>{p.name}</span>
                    {p.isSelf && <span className="tag-pill accent">You</span>}
                  </div>
                  {!p.isSelf && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => onDeletePlayer(p)}
                      aria-label={`Remove ${p.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* LOCATIONS */}
          <section className="panel">
            <h2 className="panel-title">
              <MapPin size={17} color="var(--accent-primary)" />
              Shelf Locations
            </h2>
            <form
              onSubmit={handleAddLocation}
              style={{ display: 'flex', gap: 8, marginBottom: 12 }}
            >
              <input
                className="input"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="e.g. Basement Shelf · C3"
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                <Plus size={14} />
                Add
              </button>
            </form>
            <div className="tag-row">
              {settings.savedLocations.map((loc) => (
                <span
                  key={loc}
                  className="tag-pill"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px' }}
                >
                  {loc}
                  <button
                    type="button"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: 0,
                      color: 'var(--text-muted)',
                    }}
                    onClick={() =>
                      onUpdateSettings({
                        savedLocations: settings.savedLocations.filter((l) => l !== loc),
                      })
                    }
                    aria-label={`Remove ${loc}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </section>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* APPEARANCE */}
          <section className="panel">
            <h2 className="panel-title">Appearance</h2>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 600 }}>Color Theme</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  Warm Linen (Light) or Deep Walnut (Dark)
                </div>
              </div>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn${settings.theme === 'light' ? ' active' : ''}`}
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                >
                  <Sun size={14} />
                  Light
                </button>
                <button
                  type="button"
                  className={`segmented-btn${settings.theme === 'dark' ? ' active' : ''}`}
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                >
                  <Moon size={14} />
                  Dark
                </button>
              </div>
            </div>
          </section>

          {/* CUSTOM TAGS */}
          <section className="panel">
            <h2 className="panel-title">
              <Tag size={17} color="var(--accent-primary)" />
              Saved Custom Tags
            </h2>
            <form
              onSubmit={handleAddTag}
              style={{ display: 'flex', gap: 8, marginBottom: 12 }}
            >
              <input
                className="input"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="e.g. Date Night, Solo, Quick"
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                <Plus size={14} />
                Add
              </button>
            </form>
            <div className="tag-row">
              {settings.savedTags.map((tag) => (
                <span
                  key={tag}
                  className="tag-pill accent"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px' }}
                >
                  #{tag}
                  <button
                    type="button"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: 0,
                      color: 'inherit',
                    }}
                    onClick={() =>
                      onUpdateSettings({
                        savedTags: settings.savedTags.filter((t) => t !== tag),
                      })
                    }
                    aria-label={`Remove ${tag}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </section>

          {/* DATA & RESET */}
          <section className="panel">
            <h2 className="panel-title">Local Data & Backup</h2>
            <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-secondary)' }}>
              All collection data is autosaved in <code>localStorage</code> and cover
              images are cached in <code>IndexedDB</code>. JSON/CSV export, BGG import,
              and bulk cover fetching will be added here in Phase 6.
            </p>
            <button
              type="button"
              className="btn btn-danger-soft"
              onClick={onRequestResetSampleData}
            >
              <RotateCcw size={15} />
              Reset to 10 Sample Games
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
