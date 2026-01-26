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
    connected: { color: 'bg-green-500', text: 'Connected' },
    connecting: { color: 'bg-yellow-500', text: 'Connecting...' },
    disconnected: { color: 'bg-red-500', text: 'Disconnected' },
    reconnecting: { color: 'bg-yellow-500', text: 'Reconnecting...' },
  };

  const config = statusConfig[status];

  return (
    <div className="flex items-center gap-2">
      <div className={`w-2 h-2 rounded-full ${config.color}`} />
      <span className="text-sm text-gray-400">{config.text}</span>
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
      <div className="text-green-500 font-mono text-lg">{timeString}</div>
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
          {/* Logo placeholder */}
          <div className="w-10 h-10 border-2 border-green-700 rounded flex items-center justify-center text-green-700 text-xs">
            LOGO
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-green-500">
            Edge Trading Buddy
          </h1>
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
              className="bg-gray-900 border border-green-800 rounded px-3 py-1.5 text-green-500 font-mono uppercase w-24 focus:outline-none focus:border-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* Track/Stop button */}
          <button
            onClick={handleTrackToggle}
            disabled={!isTracking && !symbolInput.trim()}
            className={`px-4 py-1.5 rounded font-bold transition-colors ${
              isTracking
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-green-600 hover:bg-green-700 text-black disabled:opacity-50 disabled:cursor-not-allowed'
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
              className="bg-gray-900 border border-green-800 rounded px-2 py-1.5 text-green-500 focus:outline-none focus:border-green-500"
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
