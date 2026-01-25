import { useWebSocket } from './hooks/useWebSocket';
import { Header } from './components/Header';
import { CurrentPriceDisplay } from './components/CurrentPriceDisplay';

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
              {/* Symbol tracking indicator */}
              <div className="text-center">
                <p className="text-gray-400 text-sm">
                  Tracking: {marketData.symbol}
                </p>
              </div>

              {/* Current price display with momentum chevrons */}
              <CurrentPriceDisplay
                price={marketData.current_price}
                momentum={marketData.momentum}
              />

              {/* Bid/Ask/Spread info */}
              <div className="text-center">
                <p className="text-gray-400 text-sm">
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
