import { AlertTriangle, RefreshCw, Wifi, WifiOff, Server } from 'lucide-react';
import type { ConnectionStatus } from '../types/websocket';

interface ErrorDisplayProps {
  error: string | null;
  connectionStatus: ConnectionStatus;
  isMockMode: boolean;
}

interface ConnectionErrorInfo {
  title: string;
  message: string;
  icon: 'wifi' | 'server' | 'warning';
  suggestion?: string;
}

function getConnectionErrorInfo(error: string | null, isMockMode: boolean): ConnectionErrorInfo | null {
  if (!error) return null;

  const errorLower = error.toLowerCase();

  // TWS/IBKR connection errors
  if (errorLower.includes('tws') || errorLower.includes('7496') || errorLower.includes('7497')) {
    return {
      title: 'TWS Connection Failed',
      message: `Cannot connect to TWS on port ${isMockMode ? '7497 (paper)' : '7496 (live)'}`,
      icon: 'server',
      suggestion: 'Ensure TWS is running and API connections are enabled in TWS settings.',
    };
  }

  // IBKR connection errors
  if (errorLower.includes('ibkr') || errorLower.includes('interactive brokers')) {
    return {
      title: 'IBKR Connection Error',
      message: error,
      icon: 'server',
      suggestion: 'Check your IBKR connection settings and ensure TWS/Gateway is running.',
    };
  }

  // WebSocket connection errors
  if (errorLower.includes('websocket') || errorLower.includes('connection error')) {
    return {
      title: 'Connection Error',
      message: 'Unable to connect to the backend server',
      icon: 'wifi',
      suggestion: 'Ensure the backend server is running on localhost:8000.',
    };
  }

  // Network errors
  if (errorLower.includes('network') || errorLower.includes('timeout')) {
    return {
      title: 'Network Error',
      message: error,
      icon: 'wifi',
      suggestion: 'Check your network connection and try again.',
    };
  }

  // Generic error
  return {
    title: 'Error',
    message: error,
    icon: 'warning',
  };
}

function getIcon(iconType: 'wifi' | 'server' | 'warning') {
  switch (iconType) {
    case 'wifi':
      return <WifiOff className="w-5 h-5" />;
    case 'server':
      return <Server className="w-5 h-5" />;
    case 'warning':
    default:
      return <AlertTriangle className="w-5 h-5" />;
  }
}

export function ErrorDisplay({ error, connectionStatus, isMockMode }: ErrorDisplayProps) {
  const errorInfo = getConnectionErrorInfo(error, isMockMode);

  // Show reconnecting status prominently
  if (connectionStatus === 'reconnecting') {
    return (
      <div className="bg-yellow-900/50 border border-yellow-700 text-yellow-300 p-4 rounded-lg mb-4">
        <div className="flex items-center gap-3">
          <RefreshCw className="w-5 h-5 animate-spin" />
          <div>
            <h3 className="font-semibold">Reconnecting...</h3>
            <p className="text-sm text-yellow-400">
              Connection lost. Attempting to reconnect to the server.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Show disconnected status
  if (connectionStatus === 'disconnected') {
    return (
      <div className="bg-red-900/50 border border-red-700 text-red-300 p-4 rounded-lg mb-4">
        <div className="flex items-center gap-3">
          <WifiOff className="w-5 h-5" />
          <div>
            <h3 className="font-semibold">Disconnected</h3>
            <p className="text-sm text-red-400">
              Not connected to the backend server. Please ensure the server is running.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Show connecting status
  if (connectionStatus === 'connecting') {
    return (
      <div className="bg-blue-900/50 border border-blue-700 text-blue-300 p-4 rounded-lg mb-4">
        <div className="flex items-center gap-3">
          <Wifi className="w-5 h-5 animate-pulse" />
          <div>
            <h3 className="font-semibold">Connecting...</h3>
            <p className="text-sm text-blue-400">
              Establishing connection to the server.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Show specific error if present
  if (errorInfo) {
    return (
      <div className="bg-red-900/50 border border-red-700 text-red-300 p-4 rounded-lg mb-4">
        <div className="flex items-start gap-3">
          {getIcon(errorInfo.icon)}
          <div className="flex-1">
            <h3 className="font-semibold">{errorInfo.title}</h3>
            <p className="text-sm text-red-400 mt-1">{errorInfo.message}</p>
            {errorInfo.suggestion && (
              <p className="text-xs text-red-500 mt-2 italic">{errorInfo.suggestion}</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
