import { useWebSocket } from './hooks/useWebSocket';
import { Header } from './components/Header';
import { CurrentPriceDisplay } from './components/CurrentPriceDisplay';
import { Level2Ladder } from './components/Level2Ladder';
import { DepthScanner } from './components/DepthScanner';
import { VwapIndicator } from './components/VwapIndicator';
import { EmaColumn } from './components/EmaColumn';
import { PositionCalculator } from './components/PositionCalculator';
import { ReferenceData } from './components/ReferenceData';
import { TradingViewPlaceholder } from './components/TradingViewPlaceholder';
import { Legend } from './components/Legend';
import { LargeOrderSettings } from './components/LargeOrderSettings';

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
    largeOrderAlert,
    largeOrderThresholds,
    updateLargeOrderThresholds,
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
        {/* Settings row */}
        <div className="flex justify-end mb-2">
          <LargeOrderSettings
            currentThresholds={largeOrderThresholds}
            onUpdateThresholds={updateLargeOrderThresholds}
          />
        </div>

        {error && (
          <div className="bg-red-900 text-red-300 p-3 rounded mb-4">
            {error}
          </div>
        )}

        {/* Wall alerts - show when large orders detected */}
        {largeOrderAlert && (largeOrderAlert.has_bid_wall || largeOrderAlert.has_ask_wall) && (
          <div className="space-y-2 mb-4">
            {largeOrderAlert.has_bid_wall && (
              <div className="bg-green-900/50 border border-green-600 text-green-300 p-3 rounded flex items-center justify-center gap-2">
                <span className="text-lg font-bold">BID WALL:</span>
                <span>{largeOrderAlert.bid_wall_count} large order{largeOrderAlert.bid_wall_count !== 1 ? 's' : ''}</span>
              </div>
            )}
            {largeOrderAlert.has_ask_wall && (
              <div className="bg-red-900/50 border border-red-600 text-red-300 p-3 rounded flex items-center justify-center gap-2">
                <span className="text-lg font-bold">ASK WALL:</span>
                <span>{largeOrderAlert.ask_wall_count} large order{largeOrderAlert.ask_wall_count !== 1 ? 's' : ''}</span>
              </div>
            )}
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

              {/* Main Level 2 Ladder */}
              <Level2Ladder
                bidLevels={marketData.bid_levels}
                askLevels={marketData.ask_levels}
                bidPrice={marketData.bid_price}
                askPrice={marketData.ask_price}
                spread={marketData.spread}
                numLevels={15}
              />

              {/* Depth Scanner - deeper order book view */}
              <DepthScanner
                bidLevels={marketData.deep_bid_levels}
                askLevels={marketData.deep_ask_levels}
                numLevels={50}
              />

              {/* VWAP Indicator - below depth scanner */}
              <VwapIndicator
                currentPrice={marketData.current_price}
                vwap={marketData.indicators.vwap}
              />

              {/* EMA Column, Position Calculator, and Reference Data - side by side */}
              <div className="flex justify-center gap-4 flex-wrap">
                <EmaColumn
                  currentPrice={marketData.current_price}
                  ema9={marketData.indicators.ema9}
                  ema20={marketData.indicators.ema20}
                  vwap={marketData.indicators.vwap}
                />
                <PositionCalculator atr={marketData.indicators.atr} />
                <ReferenceData
                  first15mOpen={marketData.indicators.first_15m_open}
                  first15mClose={marketData.indicators.first_15m_close}
                />
              </div>

              {/* TradingView Chart Placeholder */}
              <TradingViewPlaceholder height={200} />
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
      {/* Legend at bottom of page */}
      <footer className="p-4 border-t border-gray-800">
        <Legend />
      </footer>
    </div>
  );
}

export default App;
