import { Loader2, BarChart3, Activity } from 'lucide-react';
import type { ConnectionStatus } from '../types/websocket';

interface LoadingStateProps {
  isTracking: boolean;
  trackingSymbol: string | null;
  hasMarketData: boolean;
  connectionStatus: ConnectionStatus;
}

export function LoadingState({
  isTracking,
  trackingSymbol,
  hasMarketData,
  connectionStatus,
}: LoadingStateProps) {
  // Not tracking - show prompt to start
  if (!isTracking) {
    return (
      <div className="text-gray-500 text-center py-16">
        <BarChart3 className="w-16 h-16 mx-auto mb-4 opacity-30" />
        <p className="text-lg">Enter a symbol and click TRACK to begin</p>
        <p className="text-sm mt-2 text-gray-600">
          Monitor real-time Level 2 order book and price action
        </p>
      </div>
    );
  }

  // Tracking but no data yet - show loading state
  if (isTracking && !hasMarketData) {
    // Check if connection is not ready
    if (connectionStatus !== 'connected') {
      return (
        <div className="text-gray-500 text-center py-16">
          <Loader2 className="w-12 h-12 mx-auto mb-4 animate-spin opacity-50" />
          <p className="text-lg">Waiting for connection...</p>
          <p className="text-sm mt-2 text-gray-600">
            Establishing connection to server
          </p>
        </div>
      );
    }

    // Connected but waiting for data
    return (
      <div className="text-gray-500 text-center py-16">
        <div className="relative inline-block">
          <Activity className="w-16 h-16 mx-auto mb-4 opacity-30" />
          <Loader2 className="w-6 h-6 absolute top-0 right-0 animate-spin text-green-500" />
        </div>
        <p className="text-lg">
          Loading market data for{' '}
          <span className="text-green-500 font-mono">{trackingSymbol}</span>...
        </p>
        <p className="text-sm mt-2 text-gray-600">
          Waiting for market data stream
        </p>
        <div className="mt-6 flex justify-center gap-4 text-xs text-gray-600">
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span>Subscribing to Level 2</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span>Fetching indicators</span>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

interface DataFallbackProps {
  label: string;
  message?: string;
}

export function DataFallback({ label, message = 'Waiting for data...' }: DataFallbackProps) {
  return (
    <div className="text-gray-600 text-center py-4 border border-gray-800 rounded-lg bg-gray-900/50">
      <div className="flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span className="text-sm">
          {label}: {message}
        </span>
      </div>
    </div>
  );
}
