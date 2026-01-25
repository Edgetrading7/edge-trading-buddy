import { useWebSocket } from './hooks/useWebSocket';
import type { ConnectionStatus } from './types/websocket';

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

function App() {
  const {
    connectionStatus,
    marketData,
    isMockMode,
    isTracking,
    trackingSymbol,
    error,
  } = useWebSocket();

  return (
    <div className="min-h-screen bg-black text-green-500">
      <header className="p-4 border-b border-green-900 flex justify-between items-center">
        <h1 className="text-2xl font-bold">Edge Trading Buddy</h1>
        <div className="flex items-center gap-4">
          {isMockMode && (
            <span className="text-xs bg-yellow-900 text-yellow-300 px-2 py-1 rounded">
              MOCK MODE
            </span>
          )}
          <ConnectionIndicator status={connectionStatus} />
        </div>
      </header>
      <main className="p-4">
        {error && (
          <div className="bg-red-900 text-red-300 p-3 rounded mb-4">
            {error}
          </div>
        )}
        <div className="text-gray-400 space-y-2">
          <p>Connection Status: {connectionStatus}</p>
          <p>Mock Mode: {isMockMode ? 'Yes' : 'No'}</p>
          <p>Tracking: {isTracking ? `Yes (${trackingSymbol})` : 'No'}</p>
          {marketData && (
            <div className="mt-4 p-4 bg-gray-900 rounded">
              <p className="text-green-500 text-xl">
                {marketData.symbol}: ${marketData.current_price.toFixed(2)}
              </p>
              <p className="text-sm">
                Bid: ${marketData.bid_price.toFixed(2)} |
                Ask: ${marketData.ask_price.toFixed(2)} |
                Spread: ${marketData.spread.toFixed(3)}
              </p>
            </div>
          )}
          <p className="mt-4">Dashboard coming soon...</p>
        </div>
      </main>
    </div>
  );
}

export default App
