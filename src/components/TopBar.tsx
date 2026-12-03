import type { SequenceRecord } from '../types';
import { SHOWCASE_SPECIMENS } from '../lib/showcase-sequences';
import { sequenceUnit } from '../lib/defaults';

interface TopBarProps {
  record: SequenceRecord | null;
  activeSpecimenId: string | null;
  darkMode: boolean;
  isPlaying: boolean;
  exporting: boolean;
  onSelectSpecimen: (specimenId: string) => void;
  onToggleDarkMode: () => void;
  onLaunchJukebox: () => void;
  onQuickExport: () => void;
}

export function TopBar({
  record,
  activeSpecimenId,
  darkMode,
  isPlaying,
  exporting,
  onSelectSpecimen,
  onToggleDarkMode,
  onLaunchJukebox,
  onQuickExport,
}: TopBarProps) {
  return (
    <header className="atelier-topbar">
      <div className="brand-block">
        <span className="brand-stamp" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="2.5" y="2.5" width="19" height="19" rx="2" />
            <path d="M6 18V12H11V18H18V12M6 9V6H12V9H18V6" />
          </svg>
        </span>
        <div className="brand-titles">
          <h1>Sequence Art Studio</h1>
          <span className="brand-sub">MOLECULAR PRINT ATELIER</span>
        </div>
      </div>

      <div className="topbar-specimen">
        <label className="specimen-select-wrap" aria-label="Curated specimen">
          <span className="mono-label">SPECIMEN</span>
          <select
            className="specimen-select"
            value={activeSpecimenId ?? ''}
            onChange={(e) => {
              if (e.target.value) onSelectSpecimen(e.target.value);
            }}
          >
            {!activeSpecimenId && record ? (
              <option value="">{record.displayName ?? record.accession ?? 'Custom Sequence'}</option>
            ) : null}
            {SHOWCASE_SPECIMENS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.displayName} ({item.accession})
              </option>
            ))}
          </select>
        </label>

        {record ? (
          <div className="telemetry-pill" title={record.organism ?? record.displayName}>
            <span className={`type-dot ${record.sequenceType}`} />
            <span>{record.sequenceType.toUpperCase()}</span>
            <span className="sep">·</span>
            <span>
              {record.sequence.length} {sequenceUnit(record.sequenceType)}
            </span>
            {record.accession ? (
              <>
                <span className="sep">·</span>
                <span>{record.accession}</span>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className={`jukebox-launch-btn${isPlaying ? ' live' : ''}`}
          onClick={onLaunchJukebox}
          title="Launch unattended Party TV Jukebox mode (Shortcut: J)"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="2" y="4" width="20" height="14" rx="2" />
            <path d="M8 21h8M12 18v3" />
            <polygon points="10,8 16,11 10,14" fill="currentColor" stroke="none" />
          </svg>
          <span>Jukebox TV</span>
        </button>

        <button
          type="button"
          className="topbar-btn"
          onClick={onQuickExport}
          disabled={!record || exporting}
          title="Export current plate"
        >
          {exporting ? 'Exporting…' : 'Export'}
        </button>

        <button
          type="button"
          className="topbar-icon-btn"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to Archival Paper mode' : 'Switch to Darkroom mode'}
          title={darkMode ? 'Archival Paper (Light)' : 'Darkroom Bioluminescence (Dark)'}
        >
          {darkMode ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="4.5" />
              <path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
      </div>
    </header>
  );
}
