interface TradingViewPlaceholderProps {
  height?: number;
}

export function TradingViewPlaceholder({ height = 200 }: TradingViewPlaceholderProps) {
  return (
    <div
      className="w-full border-2 border-dashed border-gray-600 rounded-lg flex items-center justify-center bg-gray-900/50"
      style={{ height: `${height}px` }}
    >
      <div className="text-center">
        <p className="text-gray-400 text-lg font-mono">
          [ TradingView Chart Widget ]
        </p>
        <p className="text-gray-600 text-xs mt-2">
          MACD indicator will be configured via TradingView widget
        </p>
      </div>
    </div>
  );
}
