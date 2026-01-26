import { memo } from 'react';

interface EmaColumnProps {
  currentPrice: number;
  ema9: number;
  ema20: number;
  vwap: number;
}

interface IndicatorRowProps {
  label: string;
  value: number;
  isAbovePrice: boolean;
  isCurrentPrice?: boolean;
}

/**
 * Individual indicator row within the EMA column.
 * Displays label, value, and color coding based on price relationship.
 */
const IndicatorRow = memo(function IndicatorRow({ label, value, isAbovePrice, isCurrentPrice = false }: IndicatorRowProps) {
  // Current price uses neutral gray, others use green/red based on price position
  const colorClass = isCurrentPrice
    ? 'text-gray-200'
    : isAbovePrice
      ? 'text-green-400'
      : 'text-red-400';

  const bgClass = isCurrentPrice
    ? 'bg-gray-800'
    : isAbovePrice
      ? 'bg-green-950/70'
      : 'bg-red-950/70';

  const borderClass = isCurrentPrice
    ? 'border-gray-600'
    : isAbovePrice
      ? 'border-green-800'
      : 'border-red-800';

  return (
    <div className={`flex justify-between items-center px-3 py-2 ${bgClass} border ${borderClass} rounded value-transition`}>
      <span className="text-gray-400 text-sm font-medium">{label}</span>
      <span className={`font-mono font-bold tabular-nums value-transition ${colorClass}`}>
        ${value.toFixed(2)}
      </span>
    </div>
  );
});

/**
 * EMA Column Display component.
 * Displays a vertical column with key moving averages and current price.
 * Color coding shows relationship between current price and each indicator.
 * EMA9, EMA20, and VWAP values are from previous candle close.
 */
export const EmaColumn = memo(function EmaColumn({ currentPrice, ema9, ema20, vwap }: EmaColumnProps) {
  return (
    <div className="flex flex-col gap-1.5 w-48 bg-gray-900/50 rounded-lg p-3 border border-gray-800 card-hover">
      {/* Header */}
      <div className="text-center text-xs text-gray-500 uppercase tracking-wider mb-1">
        EMA Stack
      </div>

      {/* Current Price - always neutral/highlighted */}
      <IndicatorRow
        label="Price"
        value={currentPrice}
        isAbovePrice={true}
        isCurrentPrice={true}
      />

      {/* EMA9 - green if price above, red if below */}
      <IndicatorRow
        label="EMA9"
        value={ema9}
        isAbovePrice={currentPrice >= ema9}
      />

      {/* EMA20 - green if price above, red if below */}
      <IndicatorRow
        label="EMA20"
        value={ema20}
        isAbovePrice={currentPrice >= ema20}
      />

      {/* VWAP - green if price above, red if below */}
      <IndicatorRow
        label="VWAP"
        value={vwap}
        isAbovePrice={currentPrice >= vwap}
      />

      {/* Note about candle close values */}
      <div className="text-center text-xs text-gray-600 mt-1">
        EMA/VWAP from prev candle
      </div>
    </div>
  );
});
