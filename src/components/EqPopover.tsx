import React, { useEffect, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import { usePlayer } from '../state/PlayerContext';

interface EqPopoverProps {
  open: boolean;
  onClose: () => void;
}

const EQ_PRESETS: { id: string; label: string; bands: number[] }[] = [
  { id: 'flat', label: '原声', bands: [0, 0, 0, 0, 0] },
  { id: 'bass', label: '低音增强', bands: [6, 4, 0, 1, 2] },
  { id: 'vocal', label: '人声清晰', bands: [-2, 1, 5, 4, 1] },
  { id: 'cinema', label: '影院空间', bands: [5, 2, -1, 3, 5] },
  { id: 'late-night', label: '深夜轻听', bands: [-3, 1, 3, 1, -2] },
];

const BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'];

export const EqPopover: React.FC<EqPopoverProps> = ({ open, onClose }) => {
  const { settings, setEqPreset } = usePlayer();
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open, onClose]);

  if (!open) return null;

  const bands = settings.eqBands?.length === 5 ? settings.eqBands : [0, 0, 0, 0, 0];

  return (
    <div ref={popRef} className="eq-popover glass-shell">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600 }}>5 段音频均衡器 (EQ)</span>
        <button
          className="icon-btn"
          style={{ width: 26, height: 26 }}
          title="重置为原声"
          aria-label="重置为原声"
          onClick={() => setEqPreset('flat', [0, 0, 0, 0, 0])}
        >
          <RotateCcw size={13} />
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 14 }}>
        {EQ_PRESETS.map((p) => (
          <button
            key={p.id}
            className={`segment-btn${settings.eqPreset === p.id ? ' is-active' : ''}`}
            style={{
              height: 26,
              padding: '0 9px',
              fontSize: 11.5,
              background: settings.eqPreset === p.id ? 'var(--accent-soft)' : 'var(--glass-surface)',
              color: settings.eqPreset === p.id ? 'var(--accent-text)' : 'var(--text-secondary)',
            }}
            onClick={() => setEqPreset(p.id, p.bands)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {BAND_LABELS.map((label, idx) => {
          const val = bands[idx] ?? 0;
          return (
            <div key={label} style={{ display: 'grid', gridTemplateColumns: '48px 1fr 42px', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{label}</span>
              <input
                type="range"
                className="seek-slider"
                min={-12}
                max={12}
                step={1}
                value={val}
                onChange={(e) => {
                  const next = [...bands];
                  next[idx] = Number(e.target.value);
                  setEqPreset('custom', next);
                }}
              />
              <span style={{ fontSize: 11.5, textAlign: 'right', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                {val > 0 ? `+${val}` : val} dB
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
