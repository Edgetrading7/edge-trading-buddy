import { useState, useEffect, useMemo, createContext, useContext, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

const CAPITAL_STORAGE_KEY = 'edgeTrading_capital';
const ATR_INTERVAL_KEY = 'edgeTrading_atrInterval';
const ATR_PERIODS_KEY = 'edgeTrading_atrPeriods';

// ATR time interval options
const ATR_INTERVALS = ['1m', '5m', '15m', '30m', '1h'] as const;
type AtrInterval = typeof ATR_INTERVALS[number];

interface PositionCalculatorProps {
  atr?: number; // ATR value from market data
  onLevelsChange?: (stopLoss: number, actualEntry: number, riskPerShare: number) => void;
}

interface PositionCalculatorProviderProps extends PositionCalculatorProps {
  children: ReactNode;
}

interface PositionCalculatorContextValue {
  atr: number;
  capital: string;
  setCapital: (value: string) => void;
  stopLoss: string;
  setStopLoss: (value: string) => void;
  breakoutHigh: string;
  setBreakoutHigh: (value: string) => void;
  actualEntry: string;
  setActualEntry: (value: string) => void;
  atrInterval: AtrInterval;
  setAtrInterval: (value: AtrInterval) => void;
  atrPeriods: string;
  setAtrPeriods: (value: string) => void;
  calculations: {
    riskAmount: number;
    riskPerShare: number;
    positionSize: number;
    isValid: boolean;
  };
  atrCalculations: {
    halfAtrStop: number;
    fullAtrStop: number;
    isTooTight: boolean;
    hasValidEntry: boolean;
  };
  targets: {
    target1to1Price: number;
    target1to1Profit: number;
    target1to2Price: number;
    target1to2Profit: number;
    target18Price: number;
    target18Profit: number;
    hasValidTargets: boolean;
    actualEntryNum: number;
  };
}

const PositionCalculatorContext = createContext<PositionCalculatorContextValue | null>(null);

function usePositionCalculatorContext() {
  const context = useContext(PositionCalculatorContext);
  if (!context) {
    throw new Error('PositionCalculator components must be used within PositionCalculatorProvider');
  }
  return context;
}

/**
 * Position Calculator provider.
 * Calculates position size based on risk parameters.
 * Capital is persisted to localStorage.
 * Includes ATR-based stop loss alternatives.
 */
export function PositionCalculatorProvider({ atr = 0, onLevelsChange, children }: PositionCalculatorProviderProps) {
  // Load capital from localStorage, default to 10000
  const [capital, setCapital] = useState<string>(() => {
    const stored = localStorage.getItem(CAPITAL_STORAGE_KEY);
    return stored ?? '10000';
  });
  const [stopLoss, setStopLoss] = useState<string>('');
  const [breakoutHigh, setBreakoutHigh] = useState<string>('');
  const [actualEntry, setActualEntry] = useState<string>('');

  // ATR configuration state
  const [atrInterval, setAtrInterval] = useState<AtrInterval>(() => {
    const stored = localStorage.getItem(ATR_INTERVAL_KEY);
    return (stored as AtrInterval) || '5m';
  });
  const [atrPeriods, setAtrPeriods] = useState<string>(() => {
    const stored = localStorage.getItem(ATR_PERIODS_KEY);
    return stored ?? '10';
  });

  // Persist capital to localStorage when it changes
  useEffect(() => {
    if (capital) {
      localStorage.setItem(CAPITAL_STORAGE_KEY, capital);
    }
  }, [capital]);

  // Persist ATR configuration
  useEffect(() => {
    localStorage.setItem(ATR_INTERVAL_KEY, atrInterval);
  }, [atrInterval]);

  // Notify parent when price levels change for price crossing alerts
  useEffect(() => {
    if (onLevelsChange) {
      const stopLossNum = parseFloat(stopLoss) || 0;
      const actualEntryNum = parseFloat(actualEntry) || 0;
      const riskPerShare = actualEntryNum - stopLossNum;
      onLevelsChange(stopLossNum, actualEntryNum, riskPerShare);
    }
  }, [stopLoss, actualEntry, onLevelsChange]);

  useEffect(() => {
    if (atrPeriods) {
      localStorage.setItem(ATR_PERIODS_KEY, atrPeriods);
    }
  }, [atrPeriods]);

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

  // Calculate ATR-based stop loss alternatives
  const atrCalculations = useMemo(() => {
    const actualEntryNum = parseFloat(actualEntry) || 0;
    const stopLossNum = parseFloat(stopLoss) || 0;

    // Calculate 0.5 ATR and 1.0 ATR stop loss levels
    const halfAtrStop = actualEntryNum > 0 && atr > 0 ? actualEntryNum - (0.5 * atr) : 0;
    const fullAtrStop = actualEntryNum > 0 && atr > 0 ? actualEntryNum - (1.0 * atr) : 0;

    // Check if user's stop loss is tighter than 0.5 ATR stop
    const userRisk = actualEntryNum - stopLossNum;
    const halfAtrRisk = 0.5 * atr;
    const isTooTight = stopLossNum > 0 && actualEntryNum > 0 && atr > 0 && userRisk < halfAtrRisk;

    return {
      halfAtrStop,
      fullAtrStop,
      isTooTight,
      hasValidEntry: actualEntryNum > 0,
    };
  }, [actualEntry, stopLoss, atr]);

  // Calculate profit targets
  const targets = useMemo(() => {
    const actualEntryNum = parseFloat(actualEntry) || 0;
    const { riskPerShare, positionSize, isValid } = calculations;

    // 1:1 Target = Actual Entry + Risk/Share
    const target1to1Price = isValid ? actualEntryNum + riskPerShare : 0;
    const target1to1Profit = isValid ? positionSize * riskPerShare : 0;

    // 1:2 Target = Actual Entry + (Risk/Share * 2)
    const target1to2Price = isValid ? actualEntryNum + (riskPerShare * 2) : 0;
    const target1to2Profit = isValid ? positionSize * (riskPerShare * 2) : 0;

    // $0.18 Target = Actual Entry + 0.18
    const fixedGain = 0.18;
    const target18Price = actualEntryNum > 0 ? actualEntryNum + fixedGain : 0;
    const target18Profit = actualEntryNum > 0 && positionSize > 0 ? positionSize * fixedGain : 0;

    return {
      target1to1Price,
      target1to1Profit,
      target1to2Price,
      target1to2Profit,
      target18Price,
      target18Profit,
      hasValidTargets: isValid,
      actualEntryNum,
    };
  }, [actualEntry, calculations]);

  const value: PositionCalculatorContextValue = {
    atr,
    capital,
    setCapital,
    stopLoss,
    setStopLoss,
    breakoutHigh,
    setBreakoutHigh,
    actualEntry,
    setActualEntry,
    atrInterval,
    setAtrInterval,
    atrPeriods,
    setAtrPeriods,
    calculations,
    atrCalculations,
    targets,
  };

  return <PositionCalculatorContext.Provider value={value}>{children}</PositionCalculatorContext.Provider>;
}

export function PositionCalculatorPrimaryPanel() {
  const {
    capital,
    setCapital,
    stopLoss,
    setStopLoss,
    breakoutHigh,
    setBreakoutHigh,
    actualEntry,
    setActualEntry,
    calculations,
  } = usePositionCalculatorContext();

  return (
    <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 w-72 card-hover">
      <div className="text-center text-xs text-gray-500 uppercase tracking-wider mb-3 font-semibold">
        Position Calculator
      </div>

      <div className="space-y-3">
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

      <div className="border-t border-gray-700 my-4" />

      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">Risk (2%)</span>
          <span className="font-mono text-gray-300 tabular-nums">
            ${calculations.riskAmount.toFixed(2)}
          </span>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">Risk/Share</span>
          <span className={`font-mono tabular-nums ${calculations.riskPerShare > 0 ? 'text-gray-300' : 'text-gray-600'}`}>
            ${calculations.riskPerShare > 0 ? calculations.riskPerShare.toFixed(2) : '0.00'}
          </span>
        </div>

        <div className={`bg-gray-800/80 border rounded-lg p-3 mt-3 ${calculations.isValid ? 'border-green-800/50' : 'border-gray-600'}`}>
          <div className="text-xs text-gray-400 text-center mb-1">Position Size</div>
          <div className={`text-3xl font-bold font-mono text-center tabular-nums value-transition ${calculations.isValid ? 'text-green-400 drop-shadow-[0_0_8px_rgba(34,197,94,0.4)]' : 'text-gray-600'}`}>
            {calculations.positionSize.toLocaleString()}
          </div>
          <div className="text-xs text-gray-500 text-center mt-1">shares</div>
        </div>
      </div>
    </div>
  );
}

export function PositionCalculatorAtrPanel() {
  const {
    atr,
    atrInterval,
    setAtrInterval,
    atrPeriods,
    setAtrPeriods,
    atrCalculations,
    targets,
  } = usePositionCalculatorContext();

  return (
    <div className="bg-gray-900/50 border border-gray-800 rounded-lg p-4 w-72 card-hover">
      <div className="text-center text-xs text-gray-500 uppercase tracking-wider mb-3 font-semibold">
        ATR + Targets
      </div>

      <div className="space-y-3">
        <div className="text-center text-xs text-gray-500 uppercase tracking-wider mb-2">
          ATR Configuration
        </div>

        <div className="flex gap-2">
          <div className="flex-1">
            <label className="block text-xs text-gray-400 mb-1">Interval</label>
            <select
              value={atrInterval}
              onChange={(e) => setAtrInterval(e.target.value as AtrInterval)}
              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-2 text-gray-200 text-sm focus:outline-none focus:border-gray-500"
            >
              {ATR_INTERVALS.map((interval) => (
                <option key={interval} value={interval}>
                  {interval}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1">
            <label className="block text-xs text-gray-400 mb-1">Periods</label>
            <input
              type="number"
              min="1"
              max="50"
              value={atrPeriods}
              onChange={(e) => setAtrPeriods(e.target.value)}
              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-2 text-gray-200 text-sm font-mono focus:outline-none focus:border-gray-500"
              placeholder="10"
            />
          </div>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">Current ATR</span>
          <span className={`font-mono tabular-nums ${atr > 0 ? 'text-yellow-400' : 'text-gray-600'}`}>
            ${atr.toFixed(4)}
          </span>
        </div>

        <div className="border-t border-gray-700 my-2" />

        <div className="text-center text-xs text-gray-500 uppercase tracking-wider">
          ATR-Based Stops
        </div>

        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">0.5 ATR Stop</span>
          <span className={`font-mono tabular-nums ${atrCalculations.hasValidEntry && atr > 0 ? 'text-orange-400' : 'text-gray-600'}`}>
            ${atrCalculations.halfAtrStop > 0 ? atrCalculations.halfAtrStop.toFixed(2) : '0.00'}
          </span>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">1.0 ATR Stop</span>
          <span className={`font-mono tabular-nums ${atrCalculations.hasValidEntry && atr > 0 ? 'text-orange-400' : 'text-gray-600'}`}>
            ${atrCalculations.fullAtrStop > 0 ? atrCalculations.fullAtrStop.toFixed(2) : '0.00'}
          </span>
        </div>

        {atrCalculations.isTooTight && (
          <div className="flex items-center gap-2 bg-yellow-900/30 border border-yellow-700 rounded p-2 mt-2">
            <AlertTriangle className="w-4 h-4 text-yellow-500 flex-shrink-0" />
            <span className="text-xs text-yellow-400">
              Stop Loss tighter than 0.5 ATR - may get stopped out by normal volatility
            </span>
          </div>
        )}
      </div>

      <div className="border-t border-gray-700 my-4" />

      <div className="space-y-2">
        <div className="text-center text-xs text-gray-500 uppercase tracking-wider mb-2">
          Targets (from ${targets.actualEntryNum > 0 ? targets.actualEntryNum.toFixed(2) : '0.00'})
        </div>

        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">1:1 Target</span>
          <div className="text-right">
            <span className={`font-mono tabular-nums ${targets.hasValidTargets ? 'text-green-400' : 'text-gray-600'}`}>
              ${targets.target1to1Price > 0 ? targets.target1to1Price.toFixed(2) : '0.00'}
            </span>
            <span className={`text-xs ml-2 tabular-nums ${targets.hasValidTargets ? 'text-green-500' : 'text-gray-600'}`}>
              (+${targets.target1to1Profit > 0 ? targets.target1to1Profit.toFixed(2) : '0.00'})
            </span>
          </div>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">1:2 Target</span>
          <div className="text-right">
            <span className={`font-mono tabular-nums ${targets.hasValidTargets ? 'text-green-400' : 'text-gray-600'}`}>
              ${targets.target1to2Price > 0 ? targets.target1to2Price.toFixed(2) : '0.00'}
            </span>
            <span className={`text-xs ml-2 tabular-nums ${targets.hasValidTargets ? 'text-green-500' : 'text-gray-600'}`}>
              (+${targets.target1to2Profit > 0 ? targets.target1to2Profit.toFixed(2) : '0.00'})
            </span>
          </div>
        </div>

        <div className="flex justify-between items-center">
          <span className="text-xs text-gray-400">$0.18 Target</span>
          <div className="text-right">
            <span className={`font-mono tabular-nums ${targets.actualEntryNum > 0 ? 'text-green-400' : 'text-gray-600'}`}>
              ${targets.target18Price > 0 ? targets.target18Price.toFixed(2) : '0.00'}
            </span>
            <span className={`text-xs ml-2 tabular-nums ${targets.target18Profit > 0 ? 'text-green-500' : 'text-gray-600'}`}>
              (+${targets.target18Profit > 0 ? targets.target18Profit.toFixed(2) : '0.00'})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Backward-compatible full panel rendering.
 */
export function PositionCalculator({ atr = 0, onLevelsChange }: PositionCalculatorProps) {
  return (
    <PositionCalculatorProvider atr={atr} onLevelsChange={onLevelsChange}>
      <div className="flex flex-col gap-4">
        <PositionCalculatorPrimaryPanel />
        <PositionCalculatorAtrPanel />
      </div>
    </PositionCalculatorProvider>
  );
}
