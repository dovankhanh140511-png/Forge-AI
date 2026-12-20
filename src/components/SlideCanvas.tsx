import React from 'react';
import { SlideItem, SlideTheme } from '../types/forge';

interface SlideCanvasProps {
  slide: SlideItem;
  theme: SlideTheme;
  accentColor?: string;
  fontSizeScale?: number;
  deckTitle: string;
  index: number;
  total: number;
  compact?: boolean;
}

export const SlideCanvas: React.FC<SlideCanvasProps> = ({
  slide,
  theme,
  accentColor,
  fontSizeScale = 1,
  deckTitle,
  index,
  total,
  compact = false,
}) => {
  const accent = slide.accentOverride || accentColor || theme.accent;
  const s = compact ? 0.42 : fontSizeScale;

  const padClass = compact ? 'p-3' : 'p-7 sm:p-10';

  const renderVisual = () => {
    if (slide.visualType === 'image' && slide.imageUrl) {
      return (
        <div className="w-full h-full flex items-center justify-center overflow-hidden rounded-lg">
          <img
            src={slide.imageUrl}
            alt={slide.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover rounded-lg"
          />
        </div>
      );
    }

    if (slide.visualType === 'chart' && slide.chartData && slide.chartData.length > 0) {
      const maxVal = Math.max(...slide.chartData.map((d) => Math.abs(d.value)), 1);
      return (
        <div
          className="w-full h-full rounded-lg flex flex-col justify-center gap-3"
          style={{
            backgroundColor: theme.surface,
            padding: compact ? '6px' : '20px',
            border: `1px solid ${theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}`,
          }}
        >
          {slide.chartData.slice(0, 6).map((d, i) => (
            <div key={i} className="grid grid-cols-12 items-center gap-2">
              <span
                className="col-span-4 truncate"
                style={{ fontSize: `${Math.max(6, 12 * s)}px`, color: theme.muted }}
              >
                {d.label}
              </span>
              <div
                className="col-span-6 rounded-full overflow-hidden"
                style={{
                  height: compact ? '4px' : '12px',
                  backgroundColor: theme.isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)',
                }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.round((Math.abs(d.value) / maxVal) * 100)}%`,
                    backgroundColor: i % 2 === 0 ? accent : theme.secondaryAccent,
                  }}
                />
              </div>
              <span
                className="col-span-2 text-right font-mono tabular-nums"
                style={{ fontSize: `${Math.max(6, 12 * s)}px`, color: theme.text }}
              >
                {d.value}
              </span>
            </div>
          ))}
        </div>
      );
    }

    if (
      (slide.visualType === 'svg-flow' || slide.visualType === 'svg-grid') &&
      slide.diagramNodes &&
      slide.diagramNodes.length > 0
    ) {
      const isGrid = slide.visualType === 'svg-grid';
      return (
        <div
          className={`w-full h-full grid ${isGrid ? 'grid-cols-2' : 'grid-cols-1'} content-center`}
          style={{ gap: compact ? '4px' : '12px' }}
        >
          {slide.diagramNodes.slice(0, 4).map((n, i) => (
            <div
              key={i}
              className="rounded-lg flex flex-col justify-center"
              style={{
                backgroundColor: theme.surface,
                border: `1px solid ${theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)'}`,
                padding: compact ? '4px' : '12px 14px',
              }}
            >
              <div
                className="font-semibold truncate"
                style={{ color: accent, fontSize: `${Math.max(6, 13 * s)}px` }}
              >
                {!compact && `0${i + 1}. `}
                {n.title}
              </div>
              {!compact && (
                <div
                  className="mt-1 leading-snug line-clamp-2"
                  style={{ color: theme.muted, fontSize: `${11.5 * s}px` }}
                >
                  {n.detail}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (slide.visualType === 'image' && !slide.imageUrl && !compact) {
      return (
        <div
          className="w-full h-full rounded-lg flex flex-col items-center justify-center p-4 text-center"
          style={{
            backgroundColor: theme.surface,
            border: `1px dashed ${theme.isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.18)'}`,
          }}
        >
          <svg
            viewBox="0 0 120 72"
            className="w-24 h-14 mb-2 opacity-65"
            fill="none"
            aria-hidden="true"
          >
            <rect x="4" y="4" width="112" height="64" rx="8" stroke={accent} strokeWidth="2" />
            <circle cx="34" cy="26" r="7" fill={accent} opacity="0.55" />
            <path d="M18 58L44 34L66 52L84 38L102 58H18Z" fill={theme.secondaryAccent} opacity="0.45" />
          </svg>
          <span className="text-xs leading-snug" style={{ color: theme.muted }}>
            {slide.imagePrompt
              ? `Gợi ý ảnh: ${slide.imagePrompt.slice(0, 85)}`
              : 'Chưa gắn ảnh — hãy tải ảnh từ máy hoặc đổi sang sơ đồ SVG'}
          </span>
        </div>
      );
    }

    return null;
  };

  const visualNode = renderVisual();

  return (
    <div
      className="relative w-full aspect-video overflow-hidden flex flex-col select-none"
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        borderTop: `${compact ? 2 : 4}px solid ${accent}`,
        fontFamily: '"Be Vietnam Pro", "Plus Jakarta Sans", system-ui, sans-serif',
      }}
    >
      {/* Subtle geometric accent wash */}
      {slide.layout === 'title' && (
        <svg
          className="absolute right-0 bottom-0 w-2/5 h-full pointer-events-none opacity-25"
          viewBox="0 0 400 400"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="320" cy="280" r="180" stroke={accent} strokeWidth="1.5" />
          <circle cx="320" cy="280" r="120" stroke={theme.secondaryAccent} strokeWidth="1" />
          <line x1="120" y1="400" x2="400" y2="80" stroke={accent} strokeWidth="1" />
        </svg>
      )}

      <div className={`relative z-10 flex-1 flex flex-col min-h-0 ${padClass}`}>
        {slide.layout === 'title' || slide.layout === 'closing' ? (
          <div className="my-auto flex items-center justify-between gap-6">
            <div className={slide.imageUrl ? 'w-3/5' : 'max-w-[82%]'}>
              <div
                style={{
                  width: compact ? '20px' : '56px',
                  height: compact ? '2px' : '4px',
                  backgroundColor: accent,
                  marginBottom: compact ? '6px' : '18px',
                }}
              />
              <h2
                className="font-display font-bold leading-tight"
                style={{ fontSize: `${Math.max(9, 34 * s)}px`, textWrap: 'balance' }}
              >
                {slide.title}
              </h2>
              {(slide.subtitle || slide.bullets.length > 0) && (
                <p
                  className="mt-2 leading-relaxed"
                  style={{
                    color: theme.muted,
                    fontSize: `${Math.max(6, 15.5 * s)}px`,
                    marginTop: compact ? '4px' : '14px',
                  }}
                >
                  {slide.subtitle || slide.bullets.join(' · ')}
                </p>
              )}
            </div>
            {slide.imageUrl && (
              <div className="w-2/5 aspect-[4/3] rounded-lg overflow-hidden shrink-0">
                <img
                  src={slide.imageUrl}
                  alt={slide.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>
        ) : (
          <>
            <div className={compact ? 'mb-1.5' : 'mb-4'}>
              <h2
                className="font-display font-bold leading-snug line-clamp-2"
                style={{ fontSize: `${Math.max(8, 24 * s)}px` }}
              >
                {slide.title}
              </h2>
              {slide.subtitle && !compact && (
                <p className="mt-1 truncate" style={{ color: theme.muted, fontSize: `${13.5 * s}px` }}>
                  {slide.subtitle}
                </p>
              )}
            </div>

            {slide.layout === 'quote' ? (
              <div
                className="my-auto rounded-xl text-center flex items-center justify-center"
                style={{
                  backgroundColor: theme.surface,
                  border: `1px solid ${accent}`,
                  padding: compact ? '8px' : '32px',
                }}
              >
                <p
                  className="italic leading-relaxed"
                  style={{ fontSize: `${Math.max(7, 21 * s)}px` }}
                >
                  “{slide.bullets.join(' ') || slide.subtitle || slide.title}”
                </p>
              </div>
            ) : slide.layout === 'metrics' && slide.metrics?.length ? (
              <div className="flex-1 flex flex-col justify-center gap-3 min-h-0">
                <div
                  className="grid grid-cols-2 sm:grid-cols-4"
                  style={{ gap: compact ? '4px' : '12px' }}
                >
                  {slide.metrics.slice(0, 4).map((m, i) => (
                    <div
                      key={i}
                      className="rounded-lg text-center flex flex-col justify-center"
                      style={{
                        backgroundColor: theme.surface,
                        border: `1px solid ${theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}`,
                        padding: compact ? '4px' : '18px 10px',
                      }}
                    >
                      <div
                        className="font-display font-bold tabular-nums"
                        style={{ color: accent, fontSize: `${Math.max(8, 26 * s)}px` }}
                      >
                        {m.value}
                      </div>
                      <div
                        className="mt-1 leading-tight line-clamp-2"
                        style={{ color: theme.muted, fontSize: `${Math.max(5, 11.5 * s)}px` }}
                      >
                        {m.label}
                      </div>
                    </div>
                  ))}
                </div>
                {!compact && slide.bullets.length > 0 && (
                  <ul className="space-y-1.5 mt-2">
                    {slide.bullets.slice(0, 3).map((b, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 leading-snug"
                        style={{ color: theme.muted, fontSize: `${13.5 * s}px` }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-sm mt-1.5 shrink-0"
                          style={{ backgroundColor: accent }}
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : slide.layout === 'two-column' ? (
              <div
                className="flex-1 grid grid-cols-2 min-h-0"
                style={{ gap: compact ? '6px' : '18px' }}
              >
                <div
                  className="rounded-lg overflow-hidden"
                  style={{
                    backgroundColor: theme.surface,
                    padding: compact ? '5px' : '18px',
                  }}
                >
                  <ul className={compact ? 'space-y-0.5' : 'space-y-2.5'}>
                    {slide.bullets.map((b, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 leading-snug"
                        style={{ fontSize: `${Math.max(5.5, 14 * s)}px` }}
                      >
                        <span
                          className="rounded-sm shrink-0"
                          style={{
                            width: compact ? '3px' : '6px',
                            height: compact ? '3px' : '6px',
                            marginTop: compact ? '3px' : '7px',
                            backgroundColor: accent,
                          }}
                        />
                        <span className={compact ? 'line-clamp-1' : ''}>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div
                  className="rounded-lg overflow-hidden"
                  style={{
                    backgroundColor: theme.surface,
                    padding: compact ? '5px' : '18px',
                  }}
                >
                  {slide.rightColumnTitle && (
                    <div
                      className="font-semibold mb-1.5"
                      style={{ color: accent, fontSize: `${Math.max(6, 14 * s)}px` }}
                    >
                      {slide.rightColumnTitle}
                    </div>
                  )}
                  <ul className={compact ? 'space-y-0.5' : 'space-y-2.5'}>
                    {(slide.rightColumnBullets ?? []).map((b, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 leading-snug"
                        style={{ fontSize: `${Math.max(5.5, 14 * s)}px` }}
                      >
                        <span
                          className="rounded-sm shrink-0"
                          style={{
                            width: compact ? '3px' : '6px',
                            height: compact ? '3px' : '6px',
                            marginTop: compact ? '3px' : '7px',
                            backgroundColor: theme.secondaryAccent,
                          }}
                        />
                        <span className={compact ? 'line-clamp-1' : ''}>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : slide.layout === 'timeline' && slide.diagramNodes?.length ? (
              <div
                className="flex-1 grid items-center"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(4, slide.diagramNodes.length)}, minmax(0, 1fr))`,
                  gap: compact ? '4px' : '14px',
                }}
              >
                {slide.diagramNodes.slice(0, 4).map((n, i) => (
                  <div
                    key={i}
                    className="rounded-lg flex flex-col justify-start h-full"
                    style={{
                      backgroundColor: theme.surface,
                      border: `1px solid ${theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)'}`,
                      padding: compact ? '4px' : '16px',
                    }}
                  >
                    <div
                      className="font-mono font-semibold"
                      style={{ color: accent, fontSize: `${Math.max(6, 14 * s)}px` }}
                    >
                      0{i + 1}
                    </div>
                    <div
                      className="font-semibold mt-1 leading-tight line-clamp-2"
                      style={{ fontSize: `${Math.max(5.5, 14 * s)}px` }}
                    >
                      {n.title}
                    </div>
                    {!compact && (
                      <p
                        className="mt-2 leading-snug line-clamp-4"
                        style={{ color: theme.muted, fontSize: `${12 * s}px` }}
                      >
                        {n.detail}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div
                className={`flex-1 min-h-0 grid ${visualNode ? 'grid-cols-12' : 'grid-cols-1'} items-center`}
                style={{ gap: compact ? '6px' : '24px' }}
              >
                <ul
                  className={`${visualNode ? 'col-span-6' : ''} ${compact ? 'space-y-0.5' : 'space-y-3'}`}
                >
                  {slide.bullets.map((b, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 leading-snug"
                      style={{ fontSize: `${Math.max(5.5, 15.5 * s)}px` }}
                    >
                      <span
                        className="rounded-sm shrink-0"
                        style={{
                          width: compact ? '3px' : '6px',
                          height: compact ? '3px' : '6px',
                          marginTop: compact ? '3px' : '8px',
                          backgroundColor: accent,
                        }}
                      />
                      <span className={compact ? 'line-clamp-1' : ''}>{b}</span>
                    </li>
                  ))}
                </ul>
                {visualNode && <div className="col-span-6 h-full min-h-0">{visualNode}</div>}
              </div>
            )}
          </>
        )}
      </div>

      {!compact && slide.layout !== 'title' && (
        <div
          className="px-8 pb-3 flex items-center justify-between text-[11px] shrink-0"
          style={{ color: theme.muted }}
        >
          <span className="truncate">{deckTitle}</span>
          <span className="font-mono tabular-nums">
            {index + 1} / {total}
          </span>
        </div>
      )}
    </div>
  );
};
