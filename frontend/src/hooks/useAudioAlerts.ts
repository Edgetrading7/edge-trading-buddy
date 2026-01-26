import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LargeOrderAlert,
  StackedWallAlert,
  PriceCrossingAlert,
  PriceCrossingLevel,
} from '../types/websocket';

// Audio alert types
export type AlertType =
  | 'bid_wall'
  | 'ask_wall'
  | 'stacked_wall'
  | 'stop_loss'
  | 'target_1_1'
  | 'target_1_2'
  | 'target_018';

// Configuration for each alert sound
interface SoundConfig {
  frequency: number;
  duration: number;
  type: OscillatorType;
  volume: number;
  // For multi-tone sounds
  secondaryFrequency?: number;
  pattern?: 'single' | 'double' | 'triple';
}

// Sound configurations for different alert types
const SOUND_CONFIGS: Record<AlertType, SoundConfig> = {
  // Low tone for bid wall (support appeared)
  bid_wall: {
    frequency: 220, // A3 - low tone
    duration: 0.3,
    type: 'sine',
    volume: 0.5,
    pattern: 'single',
  },
  // High tone for ask wall (resistance appeared)
  ask_wall: {
    frequency: 880, // A5 - high tone
    duration: 0.3,
    type: 'sine',
    volume: 0.5,
    pattern: 'single',
  },
  // Distinct tone for stacked wall/iceberg
  stacked_wall: {
    frequency: 440, // A4 - middle tone
    secondaryFrequency: 550,
    duration: 0.15,
    type: 'triangle',
    volume: 0.6,
    pattern: 'triple',
  },
  // Alert tones for price crossings
  stop_loss: {
    frequency: 300,
    secondaryFrequency: 200,
    duration: 0.4,
    type: 'sawtooth',
    volume: 0.7,
    pattern: 'double',
  },
  target_1_1: {
    frequency: 523, // C5
    duration: 0.2,
    type: 'sine',
    volume: 0.5,
    pattern: 'double',
  },
  target_1_2: {
    frequency: 659, // E5
    duration: 0.2,
    type: 'sine',
    volume: 0.5,
    pattern: 'double',
  },
  target_018: {
    frequency: 784, // G5
    duration: 0.2,
    type: 'sine',
    volume: 0.5,
    pattern: 'double',
  },
};

// Cooldown in milliseconds to prevent sound spam
const ALERT_COOLDOWN_MS = 3000;

// LocalStorage keys
const STORAGE_KEY_VOLUME = 'edgeTrading_audioVolume';
const STORAGE_KEY_MUTED = 'edgeTrading_audioMuted';

export interface UseAudioAlertsReturn {
  isEnabled: boolean;
  isMuted: boolean;
  volume: number;
  enableAudio: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  playAlert: (type: AlertType) => void;
}

export function useAudioAlerts(): UseAudioAlertsReturn {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isMuted, setIsMuted] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY_MUTED);
    return saved === 'true';
  });
  const [volume, setVolumeState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY_VOLUME);
    return saved ? parseFloat(saved) : 0.5;
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const lastPlayedRef = useRef<Record<AlertType, number>>({
    bid_wall: 0,
    ask_wall: 0,
    stacked_wall: 0,
    stop_loss: 0,
    target_1_1: 0,
    target_1_2: 0,
    target_018: 0,
  });

  // Persist volume to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_VOLUME, volume.toString());
  }, [volume]);

  // Persist muted state to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_MUTED, isMuted.toString());
  }, [isMuted]);

  /**
   * Enable audio - must be called from user interaction (button click)
   * This is required by browsers to enable Web Audio API
   */
  const enableAudio = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }

    // Resume if suspended (required for Chrome)
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }

    setIsEnabled(true);
  }, []);

  /**
   * Play a single tone
   */
  const playTone = useCallback(
    (
      ctx: AudioContext,
      frequency: number,
      duration: number,
      type: OscillatorType,
      gainValue: number,
      startTime: number
    ) => {
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();

      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, startTime);

      // Apply envelope (attack, sustain, release)
      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(gainValue, startTime + 0.01);
      gainNode.gain.setValueAtTime(gainValue, startTime + duration - 0.05);
      gainNode.gain.linearRampToValueAtTime(0, startTime + duration);

      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);

      oscillator.start(startTime);
      oscillator.stop(startTime + duration);
    },
    []
  );

  /**
   * Play an alert sound
   */
  const playAlert = useCallback(
    (type: AlertType) => {
      const ctx = audioContextRef.current;
      if (!ctx || !isEnabled || isMuted) {
        return;
      }

      // Check cooldown
      const now = Date.now();
      if (now - lastPlayedRef.current[type] < ALERT_COOLDOWN_MS) {
        return;
      }
      lastPlayedRef.current[type] = now;

      const config = SOUND_CONFIGS[type];
      const gainValue = config.volume * volume;
      const startTime = ctx.currentTime;

      switch (config.pattern) {
        case 'single':
          playTone(ctx, config.frequency, config.duration, config.type, gainValue, startTime);
          break;

        case 'double':
          playTone(ctx, config.frequency, config.duration, config.type, gainValue, startTime);
          playTone(
            ctx,
            config.secondaryFrequency || config.frequency,
            config.duration,
            config.type,
            gainValue,
            startTime + config.duration + 0.05
          );
          break;

        case 'triple':
          playTone(ctx, config.frequency, config.duration, config.type, gainValue, startTime);
          playTone(
            ctx,
            config.secondaryFrequency || config.frequency,
            config.duration,
            config.type,
            gainValue,
            startTime + config.duration + 0.05
          );
          playTone(ctx, config.frequency, config.duration, config.type, gainValue, startTime + (config.duration + 0.05) * 2);
          break;

        default:
          playTone(ctx, config.frequency, config.duration, config.type, gainValue, startTime);
      }
    },
    [isEnabled, isMuted, volume, playTone]
  );

  const setVolume = useCallback((newVolume: number) => {
    setVolumeState(Math.max(0, Math.min(1, newVolume)));
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    setIsMuted(muted);
  }, []);

  // Cleanup
  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  return {
    isEnabled,
    isMuted,
    volume,
    enableAudio,
    setMuted,
    setVolume,
    playAlert,
  };
}

/**
 * Hook that connects alert states to audio alerts
 * This should be used in the main App component
 */
export function useAlertSounds(
  audioAlerts: UseAudioAlertsReturn,
  largeOrderAlert: LargeOrderAlert | null,
  stackedWallAlert: StackedWallAlert | null,
  priceCrossingAlert: PriceCrossingAlert | null
): void {
  // Track previous alert states to detect changes
  const prevLargeOrderRef = useRef<{ hasBidWall: boolean; hasAskWall: boolean }>({
    hasBidWall: false,
    hasAskWall: false,
  });
  const prevStackedWallRef = useRef<{ hasBidStack: boolean; hasAskStack: boolean }>({
    hasBidStack: false,
    hasAskStack: false,
  });
  const prevPriceCrossingRef = useRef<string | null>(null);

  // Handle large order alerts
  useEffect(() => {
    const hasBidWall = largeOrderAlert?.has_bid_wall ?? false;
    const hasAskWall = largeOrderAlert?.has_ask_wall ?? false;

    // Play sound only when wall appears (not when it disappears)
    if (hasBidWall && !prevLargeOrderRef.current.hasBidWall) {
      audioAlerts.playAlert('bid_wall');
    }
    if (hasAskWall && !prevLargeOrderRef.current.hasAskWall) {
      audioAlerts.playAlert('ask_wall');
    }

    prevLargeOrderRef.current = { hasBidWall, hasAskWall };
  }, [largeOrderAlert, audioAlerts]);

  // Handle stacked wall alerts
  useEffect(() => {
    const hasBidStack = stackedWallAlert?.has_bid_stack ?? false;
    const hasAskStack = stackedWallAlert?.has_ask_stack ?? false;

    // Play sound only when stack is detected (not when it disappears)
    if (
      (hasBidStack && !prevStackedWallRef.current.hasBidStack) ||
      (hasAskStack && !prevStackedWallRef.current.hasAskStack)
    ) {
      audioAlerts.playAlert('stacked_wall');
    }

    prevStackedWallRef.current = { hasBidStack, hasAskStack };
  }, [stackedWallAlert, audioAlerts]);

  // Handle price crossing alerts
  useEffect(() => {
    if (!priceCrossingAlert) {
      prevPriceCrossingRef.current = null;
      return;
    }

    // Create a unique key for this alert
    const alertKey = `${priceCrossingAlert.level}_${priceCrossingAlert.direction}_${priceCrossingAlert.level_price}`;

    // Only play if this is a new alert
    if (alertKey !== prevPriceCrossingRef.current) {
      const levelToAlertType: Record<PriceCrossingLevel, AlertType> = {
        stop_loss: 'stop_loss',
        target_1_1: 'target_1_1',
        target_1_2: 'target_1_2',
        target_018: 'target_018',
      };

      audioAlerts.playAlert(levelToAlertType[priceCrossingAlert.level]);
      prevPriceCrossingRef.current = alertKey;
    }
  }, [priceCrossingAlert, audioAlerts]);
}
