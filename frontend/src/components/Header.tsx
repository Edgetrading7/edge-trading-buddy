import { useState, useEffect } from 'react';
import type { ConnectionStatus } from '../types/websocket';

interface HeaderProps {
  connectionStatus: ConnectionStatus;
  isMockMode: boolean;
  isTracking: boolean;
  trackingSymbol: string | null;
  onStartTracking: (symbol: string) => void;
  onStopTracking: () => void;
}

function ConnectionIndicator({ status }: { status: ConnectionStatus }) {
  const statusConfig = {
    connected: { color: 'bg-green-500', glow: 'shadow-[0_0_6px_rgba(34,197,94,0.8)]', text: 'Connected', textColor: 'text-green-400' },
    connecting: { color: 'bg-yellow-500', glow: 'shadow-[0_0_6px_rgba(234,179,8,0.8)] animate-pulse', text: 'Connecting...', textColor: 'text-yellow-400' },
    disconnected: { color: 'bg-red-500', glow: '', text: 'Disconnected', textColor: 'text-red-400' },
    reconnecting: { color: 'bg-yellow-500', glow: 'shadow-[0_0_6px_rgba(234,179,8,0.8)] animate-pulse', text: 'Reconnecting...', textColor: 'text-yellow-400' },
  };

  const config = statusConfig[status];

  return (
    <div className="flex items-center gap-2">
      <div className={`w-2 h-2 rounded-full ${config.color} ${config.glow}`} />
      <span className={`text-sm ${config.textColor}`}>{config.text}</span>
    </div>
  );
}

function CurrentTime() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => {
      setTime(new Date());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timeString = time.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const dateString = time.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="text-right">
      <div className="text-green-400 font-mono text-lg tabular-nums">{timeString}</div>
      <div className="text-gray-400 text-xs">{dateString}</div>
      <div className="text-gray-500 text-xs">{timezone}</div>
    </div>
  );
}

export function Header({
  connectionStatus,
  isMockMode,
  isTracking,
  trackingSymbol,
  onStartTracking,
  onStopTracking,
}: HeaderProps) {
  const [symbolInput, setSymbolInput] = useState('');
  const [timeframe, setTimeframe] = useState('1m');

  // Sync input with tracking symbol when tracking changes
  useEffect(() => {
    if (isTracking && trackingSymbol) {
      setSymbolInput(trackingSymbol);
    }
  }, [isTracking, trackingSymbol]);

  const handleSymbolChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSymbolInput(e.target.value.toUpperCase());
  };

  const handleTrackToggle = () => {
    if (isTracking) {
      onStopTracking();
    } else if (symbolInput.trim()) {
      onStartTracking(symbolInput.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && symbolInput.trim() && !isTracking) {
      onStartTracking(symbolInput.trim());
    }
  };

  return (
    <header className="bg-black border-b border-green-900 px-4 py-3">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        {/* Left section: Logo and Title */}
        <div className="flex items-center gap-3">
          {/* Logo placeholder box - polished with gradient and glow */}
          <div className="w-11 h-11 border-2 border-green-500/60 rounded-lg flex items-center justify-center bg-gradient-to-br from-green-950/50 to-green-900/30 shadow-[0_0_15px_rgba(34,197,94,0.25)] animate-glow-pulse">
            <span className="text-green-400 font-bold text-xl drop-shadow-[0_0_4px_rgba(34,197,94,0.6)]">E</span>
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-green-400 tracking-tight drop-shadow-[0_0_8px_rgba(34,197,94,0.3)]">
              Edge Trading Buddy
            </h1>
            <p className="text-[10px] text-green-600 hidden sm:block -mt-0.5 tracking-wider uppercase">
              Level 2 Order Book Analysis
            </p>
          </div>
        </div>

        {/* Center section: Trading controls */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Symbol input */}
          <div className="flex items-center gap-2">
            <label htmlFor="symbol" className="text-gray-400 text-sm">
              Symbol:
            </label>
            <input
              id="symbol"
              type="text"
              value={symbolInput}
              onChange={handleSymbolChange}
              onKeyDown={handleKeyDown}
              placeholder="AAPL"
              disabled={isTracking}
              className="bg-gray-900 border border-green-800 rounded px-3 py-1.5 text-green-400 font-mono uppercase w-24 focus:outline-none focus:border-green-500 focus-glow disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* Track/Stop button */}
          <button
            onClick={handleTrackToggle}
            disabled={!isTracking && !symbolInput.trim()}
            className={`px-5 py-1.5 rounded font-bold transition-all duration-200 ${
              isTracking
                ? 'bg-red-600 hover:bg-red-500 text-white shadow-[0_0_12px_rgba(239,68,68,0.4)]'
                : 'bg-green-600 hover:bg-green-500 text-black shadow-[0_0_12px_rgba(34,197,94,0.4)] disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none'
            }`}
          >
            {isTracking ? 'STOP' : 'TRACK'}
          </button>

          {/* Timeframe dropdown */}
          <div className="flex items-center gap-2">
            <label htmlFor="timeframe" className="text-gray-400 text-sm">
              TF:
            </label>
            <select
              id="timeframe"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value)}
              className="bg-gray-900 border border-green-800 rounded px-2 py-1.5 text-green-400 focus:outline-none focus:border-green-500 focus-glow"
            >
              <option value="1m">1m</option>
              <option value="5m">5m</option>
              <option value="15m">15m</option>
            </select>
          </div>
        </div>

        {/* Right section: Status and Time */}
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-end gap-1">
            <span
              className={`text-xs px-2 py-0.5 rounded ${
                isMockMode
                  ? 'bg-yellow-900 text-yellow-300'
                  : 'bg-green-900 text-green-300'
              }`}
            >
              {isMockMode ? 'MOCK DATA' : 'LIVE DATA'}
            </span>
            <ConnectionIndicator status={connectionStatus} />
          </div>
          <div className="border-l border-green-900 pl-4">
            <CurrentTime />
          </div>
        </div>
      </div>
    </header>
  );
}
