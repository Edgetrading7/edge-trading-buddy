import { useRef, useCallback } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { useAudioAlerts, useAlertSounds } from './hooks/useAudioAlerts';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { Header } from './components/Header';
import { CurrentPriceDisplay } from './components/CurrentPriceDisplay';
import { Level2Ladder } from './components/Level2Ladder';
import { DepthScanner } from './components/DepthScanner';
import { VwapIndicator } from './components/VwapIndicator';
import { EmaColumn } from './components/EmaColumn';
import {
  PositionCalculatorProvider,
  PositionCalculatorPrimaryPanel,
  PositionCalculatorAtrPanel,
} from './components/PositionCalculator';
import { ReferenceData } from './components/ReferenceData';
import { TradingViewPlaceholder } from './components/TradingViewPlaceholder';
import { Legend } from './components/Legend';
import { AlertSettings } from './components/AlertSettings';
import { AlertBanner } from './components/AlertBanner';
import { PriceCrossingAlertBanner } from './components/PriceCrossingAlertBanner';
import { AudioControls } from './components/AudioControls';
import { KeyboardShortcutsHelp } from './components/KeyboardShortcutsHelp';
import { ErrorDisplay } from './components/ErrorDisplay';
import { LoadingState } from './components/LoadingState';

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
    stackedWallAlert,
    stackedWallConfig,
    updateStackedWallConfig,
    priceCrossingAlert,
    updatePriceLevels,
    momentumConfig,
    updateMomentumConfig,
  } = useWebSocket();

  const hasMarketData = marketData !== null;

  // Audio alerts
  const audioAlerts = useAudioAlerts();

  // Connect alert states to audio
  useAlertSounds(audioAlerts, largeOrderAlert, stackedWallAlert, priceCrossingAlert);

  // Keyboard shortcuts help modal toggle
  const helpToggleRef = useRef<(() => void) | null>(null);
  const handleToggleHelpRef = useCallback((toggle: () => void) => {
    helpToggleRef.current = toggle;
  }, []);

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onStopTracking: stopTracking,
    onToggleMute: () => audioAlerts.setMuted(!audioAlerts.isMuted),
    onToggleHelp: () => helpToggleRef.current?.(),
    isTracking,
  });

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
      <main className="flex-1 px-4 py-3">
        {/* Settings row */}
        <div className="flex justify-end items-center gap-3 mb-3">
          <AudioControls
            isEnabled={audioAlerts.isEnabled}
            isMuted={audioAlerts.isMuted}
            volume={audioAlerts.volume}
            onEnableAudio={audioAlerts.enableAudio}
            onToggleMute={() => audioAlerts.setMuted(!audioAlerts.isMuted)}
            onVolumeChange={audioAlerts.setVolume}
          />
          <AlertSettings
            largeOrderThresholds={largeOrderThresholds}
            onUpdateLargeOrderThresholds={updateLargeOrderThresholds}
            stackedWallConfig={stackedWallConfig}
            onUpdateStackedWallConfig={updateStackedWallConfig}
            momentumConfig={momentumConfig}
            onUpdateMomentumConfig={updateMomentumConfig}
          />
          <KeyboardShortcutsHelp onToggleRef={handleToggleHelpRef} />
        </div>

        {/* Error and Connection Status Display */}
        <ErrorDisplay
          error={error}
          connectionStatus={connectionStatus}
          isMockMode={isMockMode}
        />

        {/* Price Crossing Alert Banner */}
        <PriceCrossingAlertBanner alert={priceCrossingAlert} />

        {/* Main content area - responsive full-width layout */}
        <div className="w-full">
          {marketData ? (
            <div className="space-y-4 animate-fade-in-up">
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

              {/* Alert Banners - for walls and iceberg formations */}
              <AlertBanner
                largeOrderAlert={largeOrderAlert}
                stackedWallAlert={stackedWallAlert}
              />

              {/* Symbol tracking indicator */}
              <div className="text-center">
                <p className="text-gray-500 text-xs tracking-wider uppercase">
                  Tracking: <span className="text-green-400 font-mono font-semibold">{marketData.symbol}</span>
                </p>
              </div>

              {/* Current price display with momentum chevrons */}
              <CurrentPriceDisplay
                price={marketData.current_price}
                momentum={marketData.momentum}
              />

              {/* Bid/Ask/Spread info */}
              <div className="text-center">
                <p className="text-gray-500 text-xs font-mono tracking-wide tabular-nums value-transition">
                  Bid: <span className="text-green-400">${marketData.bid_price.toFixed(2)}</span>
                  {' | '}
                  Ask: <span className="text-red-400">${marketData.ask_price.toFixed(2)}</span>
                  {' | '}
                  Spread: <span className="text-yellow-400">${marketData.spread.toFixed(3)}</span>
                </p>
              </div>

              {/* Three-column grid aligned under wall bars and price */}
              <PositionCalculatorProvider
                atr={marketData.indicators.atr}
                onLevelsChange={updatePriceLevels}
              >
                <div className="w-full grid grid-cols-3 gap-4 items-start mt-2">
                  {/* Left column - flush with BID WALL left edge */}
                  <div className="justify-self-start">
                    <PositionCalculatorPrimaryPanel />
                  </div>

                  {/* Center column - stacked and centered under price display */}
                  <div className="justify-self-center flex flex-col items-center gap-4">
                    <EmaColumn
                      currentPrice={marketData.current_price}
                      ema9={marketData.indicators.ema9}
                      ema20={marketData.indicators.ema20}
                      vwap={marketData.indicators.vwap}
                    />
                    <ReferenceData
                      first15mOpen={marketData.indicators.first_15m_open}
                      first15mClose={marketData.indicators.first_15m_close}
                    />
                  </div>

                  {/* Right column - flush with ASK WALL right edge */}
                  <div className="justify-self-end">
                    <PositionCalculatorAtrPanel />
                  </div>
                </div>
              </PositionCalculatorProvider>

              {/* TradingView charts */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <TradingViewPlaceholder height={420} />
                <TradingViewPlaceholder height={420} />
              </div>

              {/* VWAP Indicator - below depth scanner */}
              <VwapIndicator
                currentPrice={marketData.current_price}
                vwap={marketData.indicators.vwap}
              />
            </div>
          ) : (
            <LoadingState
              isTracking={isTracking}
              trackingSymbol={trackingSymbol}
              hasMarketData={hasMarketData}
              connectionStatus={connectionStatus}
            />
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
