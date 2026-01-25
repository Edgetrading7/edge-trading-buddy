import { useWebSocket } from './hooks/useWebSocket';
import { Header } from './components/Header';

function App() {
  const {
    connectionStatus,
    marketData,
    isMockMode,
    isTracking,
    trackingSymbol,
    startTracking,
    stopTracking,
    error,
  } = useWebSocket();

  return (
    <div className="min-h-screen bg-black text-green-500 flex flex-col">
      <Header
        connectionStatus={connectionStatus}
        isMockMode={isMockMode}
        isTracking={isTracking}
        trackingSymbol={trackingSymbol}
        onStartTracking={startTracking}
        onStopTracking={stopTracking}
      />
      <main className="flex-1 p-4">
        {error && (
          <div className="bg-red-900 text-red-300 p-3 rounded mb-4">
            {error}
          </div>
        )}

        {/* Main content area - responsive full-width layout */}
        <div className="w-full">
          {marketData ? (
            <div className="space-y-4">
              {/* Price display placeholder - will be implemented in US-014 */}
              <div className="bg-gray-900 rounded p-4">
                <p className="text-gray-400 text-sm mb-2">
                  Tracking: {marketData.symbol}
                </p>
                <p className="text-green-500 text-2xl font-mono">
                  ${marketData.current_price.toFixed(2)}
                </p>
                <p className="text-gray-400 text-sm mt-2">
                  Bid: ${marketData.bid_price.toFixed(2)} |
                  Ask: ${marketData.ask_price.toFixed(2)} |
                  Spread: ${marketData.spread.toFixed(3)}
                </p>
              </div>

              {/* Placeholder for future components */}
              <div className="text-gray-500 text-center py-8">
                Level 2 Ladder and other components coming soon...
              </div>
            </div>
          ) : (
            <div className="text-gray-500 text-center py-12">
              {isTracking ? (
                <p>Waiting for market data...</p>
              ) : (
                <p>Enter a symbol and click TRACK to begin</p>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
