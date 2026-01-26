import { useEffect, useCallback } from 'react';

interface KeyboardShortcutsConfig {
  onStopTracking: () => void;
  onToggleMute: () => void;
  onToggleHelp?: () => void;
  isTracking: boolean;
}

/**
 * Hook for global keyboard shortcuts:
 * - Enter: Start tracking (handled in symbol input field)
 * - Escape: Stop tracking
 * - M: Toggle mute
 * - ?: Toggle help modal
 */
export function useKeyboardShortcuts({
  onStopTracking,
  onToggleMute,
  onToggleHelp,
  isTracking,
}: KeyboardShortcutsConfig) {
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      // Ignore if user is typing in an input, textarea, or select
      const target = event.target as HTMLElement;
      const isInputField =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      // Escape should work even in input fields (to stop tracking)
      if (event.key === 'Escape') {
        if (isTracking) {
          onStopTracking();
        }
        // Also blur any focused input
        if (isInputField) {
          target.blur();
        }
        return;
      }

      // Other shortcuts only work when not in input fields
      if (isInputField) {
        return;
      }

      switch (event.key) {
        case 'm':
        case 'M':
          onToggleMute();
          break;
        case '?':
          onToggleHelp?.();
          break;
      }
    },
    [onStopTracking, onToggleMute, onToggleHelp, isTracking]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);
}

// List of all available shortcuts for documentation
export const KEYBOARD_SHORTCUTS = [
  { key: 'Enter', description: 'Start tracking (when in symbol field)', context: 'Symbol input' },
  { key: 'Escape', description: 'Stop tracking', context: 'Global' },
  { key: 'M', description: 'Toggle mute', context: 'Global' },
  { key: '?', description: 'Show keyboard shortcuts', context: 'Global' },
] as const;
