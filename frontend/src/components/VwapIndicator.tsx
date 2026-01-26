import { memo } from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';

interface VwapIndicatorProps {
  currentPrice: number;
  vwap: number;
}

/**
 * VWAP Indicator component.
 * Displays VWAP value, percentage distance from current price,
 * and directional arrow showing if price is above or below VWAP.
 */
export const VwapIndicator = memo(function VwapIndicator({ currentPrice, vwap }: VwapIndicatorProps) {
  // Calculate percentage distance from VWAP
  const percentDistance = ((currentPrice - vwap) / vwap) * 100;
  const isAboveVwap = currentPrice >= vwap;

  // Color based on position relative to VWAP
  const colorClass = isAboveVwap ? 'text-green-400' : 'text-red-400';
  const glowClass = isAboveVwap
    ? 'drop-shadow-[0_0_8px_rgba(34,197,94,0.6)]'
    : 'drop-shadow-[0_0_8px_rgba(239,68,68,0.6)]';

  // Format percentage with sign
  const percentFormatted = `${percentDistance >= 0 ? '+' : ''}${percentDistance.toFixed(2)}%`;

  return (
    <div className="flex items-center justify-center gap-4 py-2.5 px-5 bg-gray-900/50 rounded-lg border border-gray-800 max-w-md mx-auto card-hover">
      {/* VWAP label and value */}
      <div className={`flex items-center gap-2 value-transition ${colorClass} ${glowClass}`}>
        <span className="text-gray-400 text-sm font-medium">VWAP:</span>
        <span className="font-mono font-bold text-lg tabular-nums">
          ${vwap.toFixed(2)}
        </span>
      </div>

      {/* Percentage distance */}
      <div className={`flex items-center gap-1 value-transition ${colorClass}`}>
        {/* Arrow indicator */}
        {isAboveVwap ? (
          <ArrowUp className="w-5 h-5" />
        ) : (
          <ArrowDown className="w-5 h-5" />
        )}
        <span className="font-mono text-sm tabular-nums">
          {percentFormatted}
        </span>
      </div>
    </div>
  );
});
