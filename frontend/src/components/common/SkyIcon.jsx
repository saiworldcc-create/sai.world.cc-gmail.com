import React from 'react';

/**
 * Soft tinted icon tile for the Sky Blue Light customer theme.
 * A rounded square in a pale tint with a crisp line icon in the matching tone.
 * Palette names mirror AppleSquircleBadge so call sites can swap 1:1.
 */
export const SKY_TONES = {
  blue:   { bg: '#eaf1ff', fg: '#1d4ed8', ring: '#d6e3ff' },
  teal:   { bg: '#e6f6fb', fg: '#0e7490', ring: '#cdeef6' },
  gold:   { bg: '#fff6db', fg: '#b45309', ring: '#fdeab0' },
  orange: { bg: '#fff1e6', fg: '#ea580c', ring: '#ffe0c7' },
  purple: { bg: '#f1edff', fg: '#6d28d9', ring: '#e2d9ff' },
  green:  { bg: '#e7f8f1', fg: '#047857', ring: '#c9efdf' },
  cyan:   { bg: '#e7f8f1', fg: '#047857', ring: '#c9efdf' },
  red:    { bg: '#fdecec', fg: '#dc2626', ring: '#fbd5d5' },
  solid:  { bg: '#1d4ed8', fg: '#ffffff', ring: '#1d4ed8' }
};

export default function SkyIcon({ icon: Icon, tone = 'blue', size = 48, strokeWidth = 2, className = '', style = {}, children }) {
  const t = SKY_TONES[tone] || SKY_TONES.blue;
  const glyph = Math.round(size * 0.48);
  return (
    <div
      className={`sky-icon-tile ${className}`}
      style={{
        width: size,
        height: size,
        minWidth: size,
        borderRadius: Math.round(size * 0.3),
        background: t.bg,
        boxShadow: `inset 0 0 0 1px ${t.ring}`,
        color: t.fg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        ...style
      }}
    >
      {Icon ? <Icon size={glyph} strokeWidth={strokeWidth} color="currentColor" /> : children}
    </div>
  );
}
