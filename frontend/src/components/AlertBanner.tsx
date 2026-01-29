import type { LargeOrderAlert, StackedWallAlert } from '../types/websocket';

interface AlertBannerProps {
  largeOrderAlert: LargeOrderAlert | null;
  stackedWallAlert: StackedWallAlert | null;
}

export function AlertBanner({ largeOrderAlert, stackedWallAlert }: AlertBannerProps) {
  const hasBidWall = largeOrderAlert?.has_bid_wall ?? false;
  const hasAskWall = largeOrderAlert?.has_ask_wall ?? false;
  const hasBidStack = stackedWallAlert?.has_bid_stack ?? false;
  const hasAskStack = stackedWallAlert?.has_ask_stack ?? false;

  const hasAnyAlert = hasBidWall || hasAskWall || hasBidStack || hasAskStack;

  if (!hasAnyAlert) {
    return null;
  }

  return (
    <div className="space-y-2 mb-4">
      {/* Stacked Wall (Iceberg) Alerts - most prominent */}
      {hasBidStack && stackedWallAlert && (
        <div className="bg-green-900/70 border-2 border-green-400 text-green-200 p-4 rounded-lg flex items-center justify-center gap-3 animate-pulse shadow-[0_0_15px_rgba(74,222,128,0.4)]">
          <span className="text-xl font-bold tracking-wide">STACKED WALL DETECTED</span>
          <span className="bg-green-700 px-3 py-1 rounded-full text-sm font-semibold">
            BID SIDE (Support)
          </span>
          <span className="text-green-300">
            {stackedWallAlert.bid_stacks.length} formation{stackedWallAlert.bid_stacks.length !== 1 ? 's' : ''}
            {stackedWallAlert.bid_stacks.length > 0 && (
              <span className="ml-2 text-sm">
                ({stackedWallAlert.bid_stacks[0].level_count} levels, {formatVolume(stackedWallAlert.bid_stacks[0].total_volume)} total vol)
              </span>
            )}
          </span>
        </div>
      )}

      {hasAskStack && stackedWallAlert && (
        <div className="bg-red-900/70 border-2 border-red-400 text-red-200 p-4 rounded-lg flex items-center justify-center gap-3 animate-pulse shadow-[0_0_15px_rgba(248,113,113,0.4)]">
          <span className="text-xl font-bold tracking-wide">STACKED WALL DETECTED</span>
          <span className="bg-red-700 px-3 py-1 rounded-full text-sm font-semibold">
            ASK SIDE (Resistance)
          </span>
          <span className="text-red-300">
            {stackedWallAlert.ask_stacks.length} formation{stackedWallAlert.ask_stacks.length !== 1 ? 's' : ''}
            {stackedWallAlert.ask_stacks.length > 0 && (
              <span className="ml-2 text-sm">
                ({stackedWallAlert.ask_stacks[0].level_count} levels, {formatVolume(stackedWallAlert.ask_stacks[0].total_volume)} total vol)
              </span>
            )}
          </span>
        </div>
      )}

      {/* Large Order Wall Alerts - combined bar */}
      {(hasBidWall || hasAskWall) && largeOrderAlert && (
        <div className="flex overflow-hidden rounded border border-gray-700">
          <div className="flex-1 bg-green-900/50 text-green-300 p-3 flex items-center justify-center gap-2 border-r border-gray-700">
            <span className="text-lg font-bold">BID WALL:</span>
            {hasBidWall ? (
              <>
                <span>
                  {largeOrderAlert.bid_wall_count} large order{largeOrderAlert.bid_wall_count !== 1 ? 's' : ''}
                </span>
                {largeOrderAlert.bid_walls.length > 0 && (
                  <span className="text-sm text-green-400 ml-2">
                    (largest: {formatVolume(Math.max(...largeOrderAlert.bid_walls.map(w => w.size)))} @ ${largeOrderAlert.bid_walls.find(w => w.size === Math.max(...largeOrderAlert.bid_walls.map(ww => ww.size)))?.price.toFixed(2)})
                  </span>
                )}
              </>
            ) : (
              <span className="text-sm text-gray-500">None</span>
            )}
          </div>

          <div className="flex-1 bg-red-900/50 text-red-300 p-3 flex items-center justify-center gap-2">
            <span className="text-lg font-bold">ASK WALL:</span>
            {hasAskWall ? (
              <>
                <span>
                  {largeOrderAlert.ask_wall_count} large order{largeOrderAlert.ask_wall_count !== 1 ? 's' : ''}
                </span>
                {largeOrderAlert.ask_walls.length > 0 && (
                  <span className="text-sm text-red-400 ml-2">
                    (largest: {formatVolume(Math.max(...largeOrderAlert.ask_walls.map(w => w.size)))} @ ${largeOrderAlert.ask_walls.find(w => w.size === Math.max(...largeOrderAlert.ask_walls.map(ww => ww.size)))?.price.toFixed(2)})
                  </span>
                )}
              </>
            ) : (
              <span className="text-sm text-gray-500">None</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Format volume in thousands (e.g., 12500 -> "12.5k")
 */
function formatVolume(volume: number): string {
  if (volume >= 1000) {
    return `${(volume / 1000).toFixed(1)}k`;
  }
  return volume.toString();
}
