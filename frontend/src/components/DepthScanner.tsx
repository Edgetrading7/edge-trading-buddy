import { Level2Entry } from '../types/websocket';
import { useMemo, memo } from 'react';

interface DepthScannerProps {
  bidLevels: Level2Entry[];
  askLevels: Level2Entry[];
  numLevels?: number;
}

/**
 * Determines if a price is a whole or half dollar (e.g., $5.00, $5.50)
 * Used for subtle vertical line markers
 */
function isWholeOrHalfDollar(price: number): boolean {
  const cents = Math.round((price % 1) * 100);
  return cents === 0 || cents === 50;
}

/**
 * Determines the size tier for color saturation and effects
 * Returns: 'normal' (<10k), 'large' (10k-20k), 'huge' (>20k)
 */
function getSizeTier(size: number): 'normal' | 'large' | 'huge' {
  if (size >= 20000) return 'huge';
  if (size >= 10000) return 'large';
  return 'normal';
}

/**
 * Single bar component for depth scanner - simplified, no labels
 */
interface DepthBarProps {
  level: Level2Entry;
  heightPercent: number;
  side: 'bid' | 'ask';
}

const DepthBar = memo(function DepthBar({ level, heightPercent, side }: DepthBarProps) {
  const sizeTier = getSizeTier(level.size);
  const isMarkerLevel = isWholeOrHalfDollar(level.price);

  // Color saturation based on size tier
  let colorClass: string;
  let glowClass = '';

  if (side === 'bid') {
    switch (sizeTier) {
      case 'huge':
        colorClass = 'bg-green-400';
        glowClass = 'shadow-[0_0_12px_rgba(74,222,128,0.8)]';
        break;
      case 'large':
        colorClass = 'bg-green-500';
        break;
      default:
        colorClass = 'bg-green-700';
    }
  } else {
    switch (sizeTier) {
      case 'huge':
        colorClass = 'bg-red-400';
        glowClass = 'shadow-[0_0_12px_rgba(248,113,113,0.8)]';
        break;
      case 'large':
        colorClass = 'bg-red-500';
        break;
      default:
        colorClass = 'bg-red-700';
    }
  }

  return (
    <div className="flex flex-col items-center flex-1 min-w-0 relative">
      {/* Bar container with fixed height - half height of main ladder */}
      <div className="h-12 w-full flex items-end justify-center px-px">
        <div
          className={`w-full ${colorClass} ${glowClass} rounded-t bar-transition`}
          style={{ height: `${Math.max(heightPercent, 5)}%` }}
        />
      </div>

      {/* Subtle vertical marker for whole/half dollar prices */}
      {isMarkerLevel && (
        <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 w-px h-14 bg-gray-600 opacity-50" />
      )}
    </div>
  );
});

/**
 * Depth Scanner component
 * Displays deeper order book view (default 50 levels each side)
 * Visual only - no price or volume labels
 * Half height of main ladder
 */
export const DepthScanner = memo(function DepthScanner({
  bidLevels,
  askLevels,
  numLevels = 50,
}: DepthScannerProps) {
  // Memoize sliced levels to avoid recalculating on every render
  const displayBidLevels = useMemo(
    () => bidLevels.slice(0, numLevels),
    [bidLevels, numLevels]
  );
  const displayAskLevels = useMemo(
    () => askLevels.slice(0, numLevels),
    [askLevels, numLevels]
  );

  // Calculate max volume for height scaling
  const maxVolume = useMemo(() => {
    const allVolumes = [
      ...displayBidLevels.map((l) => l.size),
      ...displayAskLevels.map((l) => l.size),
    ];
    return Math.max(...allVolumes, 1);
  }, [displayBidLevels, displayAskLevels]);

  // Reverse bid levels so closest to center is on the right side of bid section
  const reversedBidLevels = useMemo(
    () => [...displayBidLevels].reverse(),
    [displayBidLevels]
  );

  return (
    <div className="w-full bg-gray-900/80 rounded-lg p-4 border border-gray-800 card-hover">
      {/* Label centered above */}
      <div className="text-center mb-2">
        <span className="text-gray-500 text-xs font-semibold tracking-wider uppercase">
          Depth Scanner
        </span>
      </div>

      <div className="flex items-end justify-center">
        {/* Bid levels (green) - furthest from center on left, closest on right */}
        <div className="flex-1 flex items-end">
          {reversedBidLevels.map((level, index) => (
            <DepthBar
              key={`depth-bid-${level.price}-${index}`}
              level={level}
              heightPercent={(level.size / maxVolume) * 100}
              side="bid"
            />
          ))}
        </div>

        {/* Small center divider */}
        <div className="w-px h-12 bg-gray-600 mx-1" />

        {/* Ask levels (red) - closest to center on left, furthest on right */}
        <div className="flex-1 flex items-end">
          {displayAskLevels.map((level, index) => (
            <DepthBar
              key={`depth-ask-${level.price}-${index}`}
              level={level}
              heightPercent={(level.size / maxVolume) * 100}
              side="ask"
            />
          ))}
        </div>
      </div>
    </div>
  );
});
