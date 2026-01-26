import { memo } from 'react';
import { MomentumData } from '../types/websocket';

interface CurrentPriceDisplayProps {
  price: number;
  momentum: MomentumData;
}

/**
 * Renders momentum chevrons above the price.
 * - Bullish: >>> pointing right (smallest outside, largest adjacent to price)
 * - Bearish: <<< pointing left (smallest outside, largest adjacent to price)
 */
const MomentumChevrons = memo(function MomentumChevrons({ momentum }: { momentum: MomentumData }) {
  const { direction, strength } = momentum;
  const isBullish = direction === 'bullish';

  // Chevron sizes: smallest on outside, largest adjacent to price
  // For bullish (>>>): render in order [smallest, medium, largest]
  // For bearish (<<<): render in order [largest, medium, smallest]
  const sizes = ['text-sm', 'text-base', 'text-lg'];
  const chevronCount = Math.min(Math.max(strength, 1), 3);

  // Build array of chevrons with their sizes
  const chevrons: { size: string; key: number }[] = [];
  for (let i = 0; i < chevronCount; i++) {
    // For bullish: smallest (0) to largest (chevronCount-1)
    // For bearish: largest (chevronCount-1) to smallest (0)
    const sizeIndex = isBullish ? i : chevronCount - 1 - i;
    chevrons.push({
      size: sizes[sizeIndex] || sizes[0],
      key: i,
    });
  }

  const colorClass = isBullish ? 'text-green-500' : 'text-red-500';
  const glowClass = isBullish
    ? 'drop-shadow-[0_0_8px_rgba(34,197,94,0.8)]'
    : 'drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]';

  const chevronChar = isBullish ? '›' : '‹';

  return (
    <div
      className={`flex items-center justify-center gap-0 ${colorClass} ${glowClass}`}
      aria-label={`Momentum: ${direction}, strength ${strength}`}
    >
      {chevrons.map(({ size, key }) => (
        <span
          key={key}
          className={`${size} font-bold leading-none`}
          style={{ lineHeight: 1 }}
        >
          {chevronChar}
        </span>
      ))}
    </div>
  );
});

/**
 * Current price display with momentum chevrons.
 * Shows the current price large and centered with momentum indicators above.
 */
export const CurrentPriceDisplay = memo(function CurrentPriceDisplay({ price, momentum }: CurrentPriceDisplayProps) {
  const isBullish = momentum.direction === 'bullish';
  const colorClass = isBullish ? 'text-green-500' : 'text-red-500';
  const glowClass = isBullish
    ? 'drop-shadow-[0_0_12px_rgba(34,197,94,0.6)]'
    : 'drop-shadow-[0_0_12px_rgba(239,68,68,0.6)]';

  return (
    <div className="flex flex-col items-center justify-center py-4">
      {/* Momentum chevrons above price */}
      <MomentumChevrons momentum={momentum} />

      {/* Current price - large and centered */}
      <div
        className={`font-mono font-bold ${colorClass} ${glowClass}`}
        style={{ fontSize: '48px', lineHeight: 1.1 }}
      >
        ${price.toFixed(2)}
      </div>
    </div>
  );
});
