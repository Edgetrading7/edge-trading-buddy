/**
 * Reference Data Display Component
 * Shows first 15-minute candle open and close values for the trading day
 */

interface ReferenceDataProps {
  first15mOpen: number;
  first15mClose: number;
}

export function ReferenceData({ first15mOpen, first15mClose }: ReferenceDataProps) {
  // Check if we have valid data (values > 0 indicates data is available)
  const hasData = first15mOpen > 0 && first15mClose > 0;

  // Determine if the first 15m candle was bullish or bearish
  const isBullish = first15mClose >= first15mOpen;

  return (
    <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-3 w-48 card-hover">
      <h3 className="text-gray-500 text-xs font-semibold uppercase tracking-wider mb-2 text-center">
        First 15m Candle
      </h3>

      {hasData ? (
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <span className="text-gray-500 text-sm">Open:</span>
            <span className="text-gray-300 font-mono text-sm tabular-nums value-transition">
              ${first15mOpen.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-gray-500 text-sm">Close:</span>
            <span className={`font-mono text-sm tabular-nums value-transition ${isBullish ? 'text-green-400' : 'text-red-400'}`}>
              ${first15mClose.toFixed(2)}
            </span>
          </div>
          {/* Visual indicator of candle direction */}
          <div className="text-center mt-2">
            <span className={`text-xs value-transition font-medium ${isBullish ? 'text-green-400' : 'text-red-400'}`}>
              {isBullish ? '▲ Bullish' : '▼ Bearish'}
            </span>
          </div>
        </div>
      ) : (
        <div className="text-gray-600 text-xs text-center py-2">
          Waiting for data...
          <br />
          <span className="text-gray-700">(after 9:45 AM EST)</span>
        </div>
      )}
    </div>
  );
}
