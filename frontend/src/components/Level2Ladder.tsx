import { Level2Entry } from '../types/websocket';
import { useMemo, memo } from 'react';

interface Level2LadderProps {
  bidLevels: Level2Entry[];
  askLevels: Level2Entry[];
  bidPrice: number;
  askPrice: number;
  spread: number;
  numLevels?: number;
}

/**
 * Determines if a price is a whole or half dollar (e.g., $5.00, $5.50)
 */
function isWholeOrHalfDollar(price: number): boolean {
  const cents = Math.round((price % 1) * 100);
  return cents === 0 || cents === 50;
}

/**
 * Formats volume in thousands (e.g., 12000 -> "12")
 */
function formatVolume(size: number): string {
  return Math.round(size / 1000).toString();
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
 * Single bar component for a bid or ask level
 */
interface LevelBarProps {
  level: Level2Entry;
  heightPercent: number;
  side: 'bid' | 'ask';
  isAlternate: boolean;
}

const LevelBar = memo(function LevelBar({ level, heightPercent, side, isAlternate }: LevelBarProps) {
  const sizeTier = getSizeTier(level.size);
  const isBold = isWholeOrHalfDollar(level.price);

  // Color saturation based on size tier
  let colorClass: string;
  let glowClass = '';
  let pulseClass = '';

  if (side === 'bid') {
    switch (sizeTier) {
      case 'huge':
        colorClass = 'bg-green-400';
        glowClass = 'shadow-[0_0_12px_rgba(74,222,128,0.8)]';
        pulseClass = 'animate-pulse';
        break;
      case 'large':
        colorClass = 'bg-green-500';
        pulseClass = 'animate-pulse';
        break;
      default:
        colorClass = 'bg-green-700';
    }
  } else {
    switch (sizeTier) {
      case 'huge':
        colorClass = 'bg-red-400';
        glowClass = 'shadow-[0_0_12px_rgba(248,113,113,0.8)]';
        pulseClass = 'animate-pulse';
        break;
      case 'large':
        colorClass = 'bg-red-500';
        pulseClass = 'animate-pulse';
        break;
      default:
        colorClass = 'bg-red-700';
    }
  }

  // Alternating gray shades for price labels
  const priceColorClass = isAlternate ? 'text-gray-400' : 'text-gray-500';

  return (
    <div className="flex flex-col items-center flex-1 min-w-0">
      {/* Bar container with fixed height */}
      <div className="h-24 w-full flex items-end justify-center px-0.5">
        <div
          className={`w-full ${colorClass} ${glowClass} ${pulseClass} rounded-t bar-transition`}
          style={{ height: `${Math.max(heightPercent, 5)}%` }}
        />
      </div>

      {/* Price label */}
      <div
        className={`text-xs mt-1 truncate w-full text-center tabular-nums ${priceColorClass} ${isBold ? 'font-bold' : ''}`}
      >
        ${level.price.toFixed(2)}
      </div>

      {/* Volume label */}
      <div className={`text-xs tabular-nums ${priceColorClass}`}>
        {formatVolume(level.size)}
      </div>
    </div>
  );
});

/**
 * Spread H indicator component
 * Displays an H-shaped indicator between bid and ask prices
 * Width reflects spread size (wider spread = wider H)
 * Yellow/gold color for visibility
 */
interface SpreadIndicatorProps {
  bidPrice: number;
  askPrice: number;
  spread: number;
}

const SpreadIndicator = memo(function SpreadIndicator({ bidPrice, askPrice, spread }: SpreadIndicatorProps) {
  // H width scales with spread - min 24px, max 80px
  // This provides visual feedback about spread magnitude
  const hWidth = Math.min(Math.max(spread * 300, 24), 80);
  const svgHeight = 48;
  const strokeWidth = 4;

  return (
    <div className="flex flex-col items-center justify-end px-3 min-w-[120px]">
      {/* H indicator positioned above prices */}
      <div className="h-24 flex items-end pb-1">
        <div className="flex flex-col items-center">
          {/* H shape - two vertical legs with horizontal crossbar */}
          <svg
            width={hWidth}
            height={svgHeight}
            viewBox={`0 0 ${hWidth} ${svgHeight}`}
            className="text-yellow-500 drop-shadow-[0_0_4px_rgba(234,179,8,0.6)]"
          >
            {/* Left vertical leg */}
            <line
              x1={strokeWidth / 2}
              y1="0"
              x2={strokeWidth / 2}
              y2={svgHeight}
              stroke="currentColor"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
            />
            {/* Right vertical leg */}
            <line
              x1={hWidth - strokeWidth / 2}
              y1="0"
              x2={hWidth - strokeWidth / 2}
              y2={svgHeight}
              stroke="currentColor"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
            />
            {/* Horizontal crossbar */}
            <line
              x1={strokeWidth / 2}
              y1={svgHeight / 2}
              x2={hWidth - strokeWidth / 2}
              y2={svgHeight / 2}
              stroke="currentColor"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* Bid and Ask prices side by side */}
      <div className="flex items-center gap-2 mt-1">
        <span className="text-green-400 text-sm font-mono font-semibold tabular-nums value-transition">
          ${bidPrice.toFixed(2)}
        </span>
        <span className="text-gray-600 text-xs">|</span>
        <span className="text-red-400 text-sm font-mono font-semibold tabular-nums value-transition">
          ${askPrice.toFixed(2)}
        </span>
      </div>

      {/* Spread value in dollars below */}
      <div className="text-yellow-400 text-sm font-mono font-semibold mt-0.5 tabular-nums value-transition">
        ${spread.toFixed(3)}
      </div>
    </div>
  );
});

/**
 * Main Level 2 Ladder component
 * Displays bid/ask levels as horizontal histogram with center spread indicator
 */
export const Level2Ladder = memo(function Level2Ladder({
  bidLevels,
  askLevels,
  bidPrice,
  askPrice,
  spread,
  numLevels = 15,
}: Level2LadderProps) {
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
      <div className="flex items-end justify-center">
        {/* Bid levels (green) - furthest from center on left, closest on right */}
        <div className="flex-1 flex items-end">
          {reversedBidLevels.map((level, index) => (
            <LevelBar
              key={`bid-${level.price}-${index}`}
              level={level}
              heightPercent={(level.size / maxVolume) * 100}
              side="bid"
              isAlternate={index % 2 === 1}
            />
          ))}
        </div>

        {/* Center spread indicator */}
        <SpreadIndicator
          bidPrice={bidPrice}
          askPrice={askPrice}
          spread={spread}
        />

        {/* Ask levels (red) - closest to center on left, furthest on right */}
        <div className="flex-1 flex items-end">
          {displayAskLevels.map((level, index) => (
            <LevelBar
              key={`ask-${level.price}-${index}`}
              level={level}
              heightPercent={(level.size / maxVolume) * 100}
              side="ask"
              isAlternate={index % 2 === 1}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
