import React from 'react';
import { usePlayer } from '../state/PlayerContext';
import { getRelativeLuminance, hexToRgbTuple } from '../utils/colorMath';
import { buildBackgroundUrl } from '../utils/format';

interface AmbientBackdropProps {
  dimmed?: boolean;
}

export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({ dimmed }) => {
  const { settings } = usePlayer();
  const mode = settings.backgroundMode;

  if (mode === 'solid') {
    return (
      <div
        className={`ambient-backdrop is-solid${dimmed ? ' is-dimmed' : ''}`}
        aria-hidden="true"
      />
    );
  }

  if (mode === 'custom-palette') {
    const {
      baseHex,
      secondaryHex,
      accentHex,
      blendStyle,
      intensity,
      backgroundImageHash,
      imageBlur,
      imageDim,
    } = settings.customPalette;

    const bgUrl = buildBackgroundUrl(backgroundImageHash);
    if (blendStyle === 'image' && bgUrl) {
      const blurPx = Math.max(0, Math.min(40, imageBlur ?? 12));
      const dimAlpha = Math.max(0.1, Math.min(0.85, (imageDim ?? 42) / 100));
      const isLightScrim = getRelativeLuminance(baseHex) > 0.56 && (imageDim ?? 42) < 45;
      const scrimColor = isLightScrim
        ? `rgba(245, 247, 252, ${dimAlpha})`
        : `rgba(8, 10, 16, ${dimAlpha})`;
      const accRgb = hexToRgbTuple(accentHex);

      return (
        <div
          className={`ambient-backdrop${dimmed ? ' is-dimmed' : ''}`}
          style={{ background: baseHex }}
          aria-hidden="true"
        >
          <img
            src={bgUrl}
            alt=""
            decoding="async"
            className="custom-bg-image"
            style={{
              filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
              transform: blurPx > 0 ? 'scale(1.07)' : 'scale(1)',
            }}
          />
          <div
            className="custom-bg-scrim"
            style={{
              background: `radial-gradient(circle at 20% 15%, rgba(${accRgb}, 0.16), transparent 60%), ${scrimColor}`,
            }}
          />
        </div>
      );
    }

    const secRgb = hexToRgbTuple(secondaryHex);
    const accRgb = hexToRgbTuple(accentHex);
    const alpha = Math.max(0.08, Math.min(0.85, (intensity / 100) * 0.78));

    const background =
      blendStyle === 'gradient'
        ? `linear-gradient(135deg, ${baseHex} 0%, rgba(${secRgb}, ${alpha}) 58%, rgba(${accRgb}, ${alpha * 0.72}) 100%)`
        : baseHex;

    return (
      <div
        className={`ambient-backdrop${dimmed ? ' is-dimmed' : ''}`}
        style={{ background }}
        aria-hidden="true"
      >
        {blendStyle === 'mesh' && (
          <>
            <div
              className="ambient-orb ambient-orb-1"
              style={{
                opacity: alpha,
                background: `radial-gradient(circle, rgba(${secRgb}, 0.88), transparent 68%)`,
              }}
            />
            <div
              className="ambient-orb ambient-orb-2"
              style={{
                opacity: alpha * 0.9,
                background: `radial-gradient(circle, rgba(${accRgb}, 0.85), transparent 68%)`,
              }}
            />
            <div
              className="ambient-orb ambient-orb-3"
              style={{
                opacity: alpha * 0.6,
                background: `radial-gradient(circle, rgba(${secRgb}, 0.6), transparent 70%)`,
              }}
            />
          </>
        )}
      </div>
    );
  }

  // Default: 'gemini-mesh' (Full-spectrum Gemini multicolor aura or album cover diffusion)
  const useCover = settings.geminiColorSource === 'cover';
  return (
    <div
      className={`ambient-backdrop${useCover ? '' : ' is-gemini-chromatic'}${dimmed ? ' is-dimmed' : ''}`}
      aria-hidden="true"
    >
      {useCover ? (
        <>
          <div className="ambient-orb ambient-orb-1" />
          <div className="ambient-orb ambient-orb-2" />
          <div className="ambient-orb ambient-orb-3" />
        </>
      ) : (
        <div className="gemini-mesh-layer">
          <div className="gemini-orb gemini-orb-1" />
          <div className="gemini-orb gemini-orb-2" />
          <div className="gemini-orb gemini-orb-3" />
          <div className="gemini-orb gemini-orb-4" />
          <div className="gemini-orb gemini-orb-5" />
        </div>
      )}
    </div>
  );
};
