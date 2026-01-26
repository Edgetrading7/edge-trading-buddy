import { useState, useEffect, useMemo } from 'react';

const CAPITAL_STORAGE_KEY = 'edgeTrading_capital';

/**
 * Position Calculator Panel component.
 * Calculates position size based on risk parameters.
 * Capital is persisted to localStorage.
 */
export function PositionCalculator() {
  // Load capital from localStorage, default to 10000
  const [capital, setCapital] = useState<string>(() => {
    const stored = localStorage.getItem(CAPITAL_STORAGE_KEY);
    return stored ?? '10000';
  });
  const [stopLoss, setStopLoss] = useState<string>('');
  const [breakoutHigh, setBreakoutHigh] = useState<string>('');
  const [actualEntry, setActualEntry] = useState<string>('');

  // Persist capital to localStorage when it changes
  useEffect(() => {
    if (capital) {
      localStorage.setItem(CAPITAL_STORAGE_KEY, capital);
    }
  }, [capital]);

  // Calculate position sizing values
  const calculations = useMemo(() => {
    const capitalNum = parseFloat(capital) || 0;
    const stopLossNum = parseFloat(stopLoss) || 0;
    const actualEntryNum = parseFloat(actualEntry) || 0;

    // Risk is 2% of capital
    const riskAmount = capitalNum * 0.02;

    // Risk per share = entry - stop loss
    const riskPerShare = actualEntryNum - stopLossNum;

    // Position size = floor(risk amount / risk per share)
    // Only calculate if risk per share is positive (valid trade setup)
    const positionSize = riskPerShare > 0 ? Math.floor(riskAmount / riskPerShare) : 0;

    return {
      riskAmount,
      riskPerShare,
      positionSize,
      isValid: riskPerShare > 0 && capitalNum > 0,
    };
  }, [capital, stopLoss, actualEntry]);

  return (
    <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 w-72">
      {/* Header */}
      <div className="text-center text-xs text-gray-500 uppercase tracking-wider mb-3">
        Position Calculator
      </div>

      {/* Input Fields */}
      <div className="space-y-3">
        {/* Capital Input - persisted */}
        <div>
          <label className="block text-xs text-gray-400 mb-1">Capital</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
            <input
              type="number"
              value={capital}
              onChange={(e) => setCapital(e.target.value)}
              className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 pl-7 text-gray-200 font-mono focus:outline-none focus:border-gray-500"
              placeholder="10000"
            />
          </div>
        </div>

        {/* Stop Loss Input - red themed */}
        <div>
          <label className="block text-xs text-red-400 mb-1">Stop Loss (Low Prev)</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-red-500">$</span>
            <input
              type="number"
              step="0.01"
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
              className="w-full bg-gray-800 border border-red-700 rounded px-3 py-2 pl-7 text-red-400 font-mono focus:outline-none focus:border-red-500"
              placeholder="0.00"
            />
          </div>
        </div>

        {/* Breakout High Input - orange themed */}
        <div>
          <label className="block text-xs text-orange-400 mb-1">Breakout High</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-orange-500">$</span>
            <input
              type="number"
              step="0.01"
              value={breakoutHigh}
              onChange={(e) => setBreakoutHigh(e.target.value)}
              className="w-full bg-gray-800 border border-orange-700 rounded px-3 py-2 pl-7 text-orange-400 font-mono focus:outline-none focus:border-orange-500"
              placeholder="0.00"
            />
          </div>
        </div>

        {/* Actual Entry Input - green themed with highlight */}
        <div>
          <label className="block text-xs text-green-400 mb-1">Actual Entry</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-green-500">$</span>
            <input
              type="number"
              step="0.01"
              value={actualEntry}
              onChange={(e) => setActualEntry(e.target.value)}
              className="w-full bg-gray-800 border-2 border-green-600 rounded px-3 py-2 pl-7 text-green-400 font-mono focus:outline-none focus:border-green-400 shadow-[0_0_8px_rgba(34,197,94,0.3)]"
              placeholder="0.00"
            />
          </div>
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-gray-700 my-4" />

      {/* Calculated Values */}
      <div className="space-y-2">
        {/* Risk (2%) */}
        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">Risk (2%)</span>
          <span className="font-mono text-gray-300">
            ${calculations.riskAmount.toFixed(2)}
          </span>
        </div>

        {/* Risk per Share */}
        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">Risk/Share</span>
          <span className={`font-mono ${calculations.riskPerShare > 0 ? 'text-gray-300' : 'text-gray-600'}`}>
            ${calculations.riskPerShare > 0 ? calculations.riskPerShare.toFixed(2) : '0.00'}
          </span>
        </div>

        {/* Position Size - large and prominent */}
        <div className="bg-gray-800 border border-gray-600 rounded p-3 mt-3">
          <div className="text-xs text-gray-400 text-center mb-1">Position Size</div>
          <div className={`text-3xl font-bold font-mono text-center ${calculations.isValid ? 'text-green-400' : 'text-gray-600'}`}>
            {calculations.positionSize.toLocaleString()}
          </div>
          <div className="text-xs text-gray-500 text-center mt-1">shares</div>
        </div>
      </div>
    </div>
  );
}
