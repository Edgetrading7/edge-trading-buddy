import { useEffect, useState } from 'react';
import { TrendingUp, TrendingDown, AlertTriangle, Target } from 'lucide-react';
import type { PriceCrossingAlert, PriceCrossingLevel } from '../types/websocket';

interface PriceCrossingAlertBannerProps {
  alert: PriceCrossingAlert | null;
  onDismiss?: () => void;
}

/**
 * Get styling and icon for a price crossing alert based on level.
 */
function getAlertStyle(level: PriceCrossingLevel) {
  switch (level) {
    case 'stop_loss':
      return {
        bgColor: 'bg-red-900/90',
        borderColor: 'border-red-500',
        textColor: 'text-red-300',
        glowColor: 'shadow-[0_0_20px_rgba(239,68,68,0.5)]',
        Icon: AlertTriangle,
        iconColor: 'text-red-400',
      };
    case 'target_1_1':
      return {
        bgColor: 'bg-green-900/90',
        borderColor: 'border-green-500',
        textColor: 'text-green-300',
        glowColor: 'shadow-[0_0_20px_rgba(34,197,94,0.5)]',
        Icon: Target,
        iconColor: 'text-green-400',
      };
    case 'target_1_2':
      return {
        bgColor: 'bg-green-900/90',
        borderColor: 'border-green-400',
        textColor: 'text-green-300',
        glowColor: 'shadow-[0_0_20px_rgba(74,222,128,0.5)]',
        Icon: TrendingUp,
        iconColor: 'text-green-400',
      };
    case 'target_018':
      return {
        bgColor: 'bg-emerald-900/90',
        borderColor: 'border-emerald-500',
        textColor: 'text-emerald-300',
        glowColor: 'shadow-[0_0_20px_rgba(16,185,129,0.5)]',
        Icon: TrendingUp,
        iconColor: 'text-emerald-400',
      };
    default:
      return {
        bgColor: 'bg-gray-800',
        borderColor: 'border-gray-600',
        textColor: 'text-gray-300',
        glowColor: '',
        Icon: AlertTriangle,
        iconColor: 'text-gray-400',
      };
  }
}

/**
 * Get display name for a price crossing level.
 */
function getLevelDisplayName(level: PriceCrossingLevel): string {
  switch (level) {
    case 'stop_loss':
      return 'STOP LOSS';
    case 'target_1_1':
      return '1:1 TARGET';
    case 'target_1_2':
      return '1:2 TARGET';
    case 'target_018':
      return '$0.18 TARGET';
    default:
      return level;
  }
}

/**
 * Price Crossing Alert Banner component.
 * Displays a prominent banner when price crosses key trading levels.
 * Auto-dismisses after a configurable duration.
 */
export function PriceCrossingAlertBanner({ alert, onDismiss }: PriceCrossingAlertBannerProps) {
  const [visible, setVisible] = useState(false);
  const [currentAlert, setCurrentAlert] = useState<PriceCrossingAlert | null>(null);

  // Show/hide animation when alert changes
  useEffect(() => {
    if (alert) {
      setCurrentAlert(alert);
      setVisible(true);

      // Auto-dismiss after 5 seconds
      const timer = setTimeout(() => {
        setVisible(false);
        if (onDismiss) {
          onDismiss();
        }
      }, 5000);

      return () => clearTimeout(timer);
    } else {
      setVisible(false);
    }
  }, [alert, onDismiss]);

  if (!visible || !currentAlert) {
    return null;
  }

  const style = getAlertStyle(currentAlert.level);
  const levelName = getLevelDisplayName(currentAlert.level);
  const isStopLoss = currentAlert.level === 'stop_loss';
  const DirectionIcon = currentAlert.direction === 'up' ? TrendingUp : TrendingDown;

  return (
    <div
      className={`${style.bgColor} ${style.borderColor} border-2 rounded-lg p-4 mb-4 ${style.glowColor} animate-pulse`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <style.Icon className={`w-8 h-8 ${style.iconColor}`} />
          <div>
            <div className={`text-lg font-bold ${style.textColor}`}>
              {levelName} {isStopLoss ? 'TRIGGERED' : 'REACHED'}
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-400">
              <DirectionIcon className="w-4 h-4" />
              <span>
                Price ${currentAlert.current_price.toFixed(2)} crossed ${currentAlert.level_price.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className={`text-2xl font-bold font-mono ${style.textColor}`}>
            ${currentAlert.current_price.toFixed(2)}
          </div>
          <div className="text-xs text-gray-500">
            {currentAlert.symbol}
          </div>
        </div>
      </div>
    </div>
  );
}
