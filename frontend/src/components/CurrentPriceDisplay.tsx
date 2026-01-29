import { memo } from 'react';
import { MomentumData } from '../types/websocket';

interface CurrentPriceDisplayProps {
  price: number;
  momentum: MomentumData;
}

type ChevronTone = 'bullish' | 'bearish' | 'neutral';
type ChevronSide = 'left' | 'right';

const CHEVRON_SIZES_LEFT = ['text-[44px]', 'text-[36px]', 'text-[28px]'];
const CHEVRON_SIZES_RIGHT = ['text-[28px]', 'text-[36px]', 'text-[44px]'];

const MomentumChevrons = memo(function MomentumChevrons({
  side,
  activeCount,
  tone,
}: {
  side: ChevronSide;
  activeCount: number;
  tone: ChevronTone;
}) {
  const sizes = side === 'left' ? CHEVRON_SIZES_LEFT : CHEVRON_SIZES_RIGHT;
  const chevronChar = side === 'left' ? '‹' : '›';
  const activeColor =
    tone === 'bullish' ? 'text-green-400' : tone === 'bearish' ? 'text-red-400' : 'text-slate-500/40';
  const glowClass =
    tone === 'bullish'
      ? 'drop-shadow-[0_0_10px_rgba(34,197,94,0.9)]'
      : tone === 'bearish'
        ? 'drop-shadow-[0_0_10px_rgba(239,68,68,0.9)]'
        : '';

  return (
    <div className={`flex items-center justify-center gap-1 value-transition ${glowClass}`}>
      {sizes.map((size, index) => {
        const isActive =
          activeCount > 0 &&
          (side === 'left' ? index >= sizes.length - activeCount : index < activeCount) &&
          tone !== 'neutral';

        return (
          <span
            key={`${side}-${index}`}
            className={`${size} font-bold leading-none ${isActive ? activeColor : 'text-slate-500/30'}`}
            style={{ lineHeight: 1 }}
          >
            {chevronChar}
          </span>
        );
      })}
    </div>
  );
});

/**
 * Current price display with momentum chevrons.
 * Shows the current price centered with chevrons on both sides.
 */
export const CurrentPriceDisplay = memo(function CurrentPriceDisplay({ price, momentum }: CurrentPriceDisplayProps) {
  const isBullish = momentum.direction === 'bullish';
  const isBearish = momentum.direction === 'bearish';
  const isNeutral = momentum.direction === 'neutral' || momentum.strength === 0;

  const colorClass = isBullish
    ? 'text-green-400'
    : isBearish
      ? 'text-red-400'
      : 'text-slate-300';
  const glowClass = isBullish
    ? 'drop-shadow-[0_0_16px_rgba(34,197,94,0.7)]'
    : isBearish
      ? 'drop-shadow-[0_0_16px_rgba(239,68,68,0.7)]'
      : '';

  const leftActive = isBearish ? momentum.strength : 0;
  const rightActive = isBullish ? momentum.strength : 0;

  return (
    <div className="flex items-center justify-center gap-4 py-4">
      <MomentumChevrons
        side="left"
        activeCount={isNeutral ? 0 : leftActive}
        tone={isBearish ? 'bearish' : 'neutral'}
      />

      {/* Current price - large and centered with smooth color and glow transitions */}
      <div
        className={`font-mono font-bold tabular-nums value-transition ${colorClass} ${glowClass}`}
        style={{ fontSize: '52px', lineHeight: 1.1, minWidth: '200px', textAlign: 'center' }}
      >
        ${price.toFixed(2)}
      </div>

      <MomentumChevrons
        side="right"
        activeCount={isNeutral ? 0 : rightActive}
        tone={isBullish ? 'bullish' : 'neutral'}
      />
    </div>
  );
});
