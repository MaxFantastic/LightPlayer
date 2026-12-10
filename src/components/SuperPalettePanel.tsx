import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { extractImageThemeColors } from '../engine/colorExtractor';
import { CustomBlendStyle, CustomPaletteConfig } from '../types';
import { hexToHsv, hsvToHex, normalizeHex } from '../utils/colorMath';
import { buildBackgroundUrl } from '../utils/format';

interface SuperPalettePanelProps {
  value: CustomPaletteConfig;
  onChange: (next: CustomPaletteConfig) => void;
}

type SlotKey = 'baseHex' | 'secondaryHex' | 'accentHex';

const PRESETS: { name: string; config: Omit<CustomPaletteConfig, 'imageBlur' | 'imageDim'> }[] = [
  {
    name: '极光蔚蓝',
    config: { baseHex: '#0d1526', secondaryHex: '#2563eb', accentHex: '#38bdf8', blendStyle: 'mesh', intensity: 72 },
  },
  {
    name: '樱花薄雾',
    config: { baseHex: '#fdf2f6', secondaryHex: '#f472b6', accentHex: '#e11d48', blendStyle: 'mesh', intensity: 52 },
  },
  {
    name: '薄荷青柠',
    config: { baseHex: '#effaf6', secondaryHex: '#34d399', accentHex: '#059669', blendStyle: 'mesh', intensity: 48 },
  },
  {
    name: '赛博紫夜',
    config: { baseHex: '#120d24', secondaryHex: '#7c3aed', accentHex: '#ec4899', blendStyle: 'mesh', intensity: 75 },
  },
  {
    name: '落日琥珀',
    config: { baseHex: '#1f130d', secondaryHex: '#ea580c', accentHex: '#f59e0b', blendStyle: 'gradient', intensity: 66 },
  },
  {
    name: '森系墨绿',
    config: { baseHex: '#0c1c17', secondaryHex: '#10b981', accentHex: '#34d399', blendStyle: 'mesh', intensity: 60 },
  },
  {
    name: '奶油象牙',
    config: { baseHex: '#f7f4ec', secondaryHex: '#fbbf24', accentHex: '#d97706', blendStyle: 'gradient', intensity: 36 },
  },
  {
    name: '网易深曜',
    config: { baseHex: '#141418', secondaryHex: '#3f3f46', accentHex: '#ec4141', blendStyle: 'solid', intensity: 50 },
  },
];

const DEFAULT_CUSTOM: CustomPaletteConfig = {
  baseHex: '#121829',
  secondaryHex: '#5b3cc4',
  accentHex: '#3b82f6',
  blendStyle: 'mesh',
  intensity: 68,
  imageBlur: 12,
  imageDim: 42,
};

export const SuperPalettePanel: React.FC<SuperPalettePanelProps> = ({ value, onChange }) => {
  const [activeSlot, setActiveSlot] = useState<SlotKey>('secondaryHex');
  const activeHex = value[activeSlot];
  const [hsv, setHsv] = useState(() => hexToHsv(activeHex));
  const [hexDraft, setHexDraft] = useState(activeHex);
  const [extracting, setExtracting] = useState(false);

  const svCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hueCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingSvRef = useRef(false);
  const draggingHueRef = useRef(false);

  const bgImageUrl = buildBackgroundUrl(value.backgroundImageHash);

  useEffect(() => {
    setHsv(hexToHsv(activeHex));
    setHexDraft(activeHex);
  }, [activeHex, activeSlot]);

  useEffect(() => {
    const canvas = svCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width: w, height: h } = canvas;

    ctx.fillStyle = hsvToHex(hsv.h, 1, 1);
    ctx.fillRect(0, 0, w, h);

    const whiteGrad = ctx.createLinearGradient(0, 0, w, 0);
    whiteGrad.addColorStop(0, 'rgba(255,255,255,1)');
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    const blackGrad = ctx.createLinearGradient(0, 0, 0, h);
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    blackGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(0, 0, w, h);
  }, [hsv.h]);

  useEffect(() => {
    const canvas = hueCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#ff0000');
    grad.addColorStop(1 / 6, '#ffff00');
    grad.addColorStop(2 / 6, '#00ff00');
    grad.addColorStop(3 / 6, '#00ffff');
    grad.addColorStop(4 / 6, '#0000ff');
    grad.addColorStop(5 / 6, '#ff00ff');
    grad.addColorStop(1, '#ff0000');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }, []);

  const commitHsv = (nextHsv: { h: number; s: number; v: number }) => {
    setHsv(nextHsv);
    const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setHexDraft(nextHex);
    onChange({ ...value, [activeSlot]: nextHex });
  };

  const pickSvFromEvent = (clientX: number, clientY: number) => {
    const canvas = svCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    commitHsv({ h: hsv.h, s, v });
  };

  const pickHueFromEvent = (clientX: number) => {
    const canvas = hueCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    commitHsv({ h: ratio * 360, s: hsv.s, v: hsv.v });
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (draggingSvRef.current) pickSvFromEvent(e.clientX, e.clientY);
      else if (draggingHueRef.current) pickHueFromEvent(e.clientX);
    };
    const onUp = () => {
      draggingSvRef.current = false;
      draggingHueRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  });

  const handleUploadImage = async () => {
    const picked = await window.lightPlayer.pickBackgroundImage();
    if (!picked) return;
    const url = buildBackgroundUrl(picked.imageHash);
    if (!url) return;

    setExtracting(true);
    try {
      const extracted = await extractImageThemeColors(url);
      onChange({
        ...value,
        blendStyle: 'image',
        backgroundImageHash: picked.imageHash,
        baseHex: extracted.baseHex,
        secondaryHex: extracted.secondaryHex,
        accentHex: extracted.accentHex,
      });
    } finally {
      setExtracting(false);
    }
  };

  const handleReExtractFromImage = async () => {
    if (!bgImageUrl) return;
    setExtracting(true);
    try {
      const extracted = await extractImageThemeColors(bgImageUrl);
      onChange({
        ...value,
        baseHex: extracted.baseHex,
        secondaryHex: extracted.secondaryHex,
        accentHex: extracted.accentHex,
      });
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="super-palette">
      {/* 1. Target Color Slot Switcher + Swatch Preview */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div className="segmented-control">
          {(
            [
              { key: 'baseHex', label: '背景底色' },
              { key: 'secondaryHex', label: '流光副色' },
              { key: 'accentHex', label: '交互强调色' },
            ] as { key: SlotKey; label: string }[]
          ).map((slot) => (
            <button
              key={slot.key}
              className={`segment-btn${activeSlot === slot.key ? ' is-active' : ''}`}
              onClick={() => setActiveSlot(slot.key)}
            >
              <span
                className="palette-dot-mini"
                style={{ backgroundColor: value[slot.key] }}
              />
              <span>{slot.label}</span>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            className="glass-input"
            style={{ width: 98, height: 30, padding: '0 10px', fontFamily: 'var(--font-mono)', fontSize: 12 }}
            value={hexDraft}
            onChange={(e) => {
              const raw = e.target.value;
              setHexDraft(raw);
              if (/^#?[0-9a-fA-F]{6}$/.test(raw.trim())) {
                const norm = normalizeHex(raw, activeHex);
                setHsv(hexToHsv(norm));
                onChange({ ...value, [activeSlot]: norm });
              }
            }}
            aria-label="HEX 颜色值"
          />
          <button
            className="glass-button"
            style={{ height: 30, padding: '0 10px', fontSize: 12 }}
            title="恢复默认调色盘"
            onClick={() => onChange(DEFAULT_CUSTOM)}
          >
            <RotateCcw size={13} />
            <span>重置</span>
          </button>
        </div>
      </div>

      {/* 2. QQNT-style 2D Color Pad + Hue Bar */}
      <div className="palette-picker-grid">
        <div className="palette-canvas-Column">
          <div className="palette-sv-wrap">
            <canvas
              ref={svCanvasRef}
              width={280}
              height={150}
              className="palette-sv-canvas"
              onPointerDown={(e) => {
                draggingSvRef.current = true;
                pickSvFromEvent(e.clientX, e.clientY);
              }}
            />
            <div
              className="palette-sv-reticle"
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                backgroundColor: activeHex,
              }}
            />
          </div>

          <div className="palette-hue-wrap">
            <canvas
              ref={hueCanvasRef}
              width={280}
              height={14}
              className="palette-hue-canvas"
              onPointerDown={(e) => {
                draggingHueRef.current = true;
                pickHueFromEvent(e.clientX);
              }}
            />
            <div
              className="palette-hue-thumb"
              style={{ left: `${(hsv.h / 360) * 100}%` }}
            />
          </div>
        </div>

        {/* 3. Blend Mode + Intensity + Curated Presets */}
        <div className="palette-controls-col">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>背景模式</span>
            <div className="segmented-control" style={{ flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'solid', label: '纯色' },
                  { id: 'gradient', label: '渐变' },
                  { id: 'mesh', label: '弥散流光' },
                  { id: 'image', label: '图片背景' },
                ] as { id: CustomBlendStyle; label: string }[]
              ).map((b) => (
                <button
                  key={b.id}
                  className={`segment-btn${value.blendStyle === b.id ? ' is-active' : ''}`}
                  onClick={() => onChange({ ...value, blendStyle: b.id })}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {value.blendStyle !== 'image' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                <span>色彩氛围强度</span>
                <span>{value.intensity}%</span>
              </div>
              <input
                type="range"
                className="seek-slider"
                min={10}
                max={100}
                value={value.intensity}
                onChange={(e) => onChange({ ...value, intensity: Number(e.target.value) })}
              />
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>精选配色方案</span>
            <div className="palette-presets">
              {PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  className="palette-preset-chip"
                  title={preset.name}
                  onClick={() =>
                    onChange({
                      ...value,
                      ...preset.config,
                    })
                  }
                >
                  <span
                    className="palette-preset-swatch"
                    style={{
                      background: `linear-gradient(135deg, ${preset.config.baseHex} 0%, ${preset.config.secondaryHex} 60%, ${preset.config.accentHex} 100%)`,
                    }}
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Custom Wallpaper Upload + Auto Dominant Color Extraction */}
      <div className="palette-image-box">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>自定义图片背景 · 主色调自动适配</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              上传喜欢的壁纸或专辑图作为背景，自动提取主色调同步给按钮、进度条和明暗对比度
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="glass-button glass-button-primary"
              disabled={extracting}
              onClick={() => void handleUploadImage()}
            >
              <ImagePlus size={14} />
              <span>{bgImageUrl ? '更换背景图片' : '上传背景图片'}</span>
            </button>

            {bgImageUrl && (
              <>
                <button
                  className="glass-button"
                  disabled={extracting}
                  title="重新从当前图片提取主色调"
                  onClick={() => void handleReExtractFromImage()}
                >
                  <Sparkles size={14} />
                  <span>提取主色调</span>
                </button>
                <button
                  className="icon-btn"
                  title="清除自定义图片"
                  onClick={() =>
                    onChange({
                      ...value,
                      backgroundImageHash: undefined,
                      blendStyle: 'mesh',
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
          </div>
        </div>

        {bgImageUrl && (
          <div className="palette-image-preview-row">
            <img src={bgImageUrl} alt="自定义背景预览" className="palette-image-thumb" />

            <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>背景模糊度</span>
                  <span>{value.imageBlur ?? 12} px</span>
                </div>
                <input
                  type="range"
                  className="seek-slider"
                  min={0}
                  max={36}
                  value={value.imageBlur ?? 12}
                  onChange={(e) => onChange({ ...value, imageBlur: Number(e.target.value) })}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                  <span>遮罩深浅度（保障文字清晰）</span>
                  <span>{value.imageDim ?? 42}%</span>
                </div>
                <input
                  type="range"
                  className="seek-slider"
                  min={15}
                  max={80}
                  value={value.imageDim ?? 42}
                  onChange={(e) => onChange({ ...value, imageDim: Number(e.target.value) })}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
