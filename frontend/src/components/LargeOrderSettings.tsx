import { useState, useEffect, useCallback } from 'react';
import { Settings } from 'lucide-react';

const STORAGE_KEY_LARGE = 'edgeTrading_largeOrderThreshold';
const STORAGE_KEY_HUGE = 'edgeTrading_hugeOrderThreshold';

interface LargeOrderSettingsProps {
  currentThresholds: { large: number; huge: number };
  onUpdateThresholds: (large: number, huge: number) => void;
}

export function LargeOrderSettings({
  currentThresholds,
  onUpdateThresholds,
}: LargeOrderSettingsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [largeThreshold, setLargeThreshold] = useState(currentThresholds.large);
  const [hugeThreshold, setHugeThreshold] = useState(currentThresholds.huge);

  // Load from localStorage on mount
  useEffect(() => {
    const storedLarge = localStorage.getItem(STORAGE_KEY_LARGE);
    const storedHuge = localStorage.getItem(STORAGE_KEY_HUGE);

    let newLarge = currentThresholds.large;
    let newHuge = currentThresholds.huge;

    if (storedLarge) {
      const parsed = parseInt(storedLarge, 10);
      if (!isNaN(parsed) && parsed > 0) {
        newLarge = parsed;
        setLargeThreshold(parsed);
      }
    }

    if (storedHuge) {
      const parsed = parseInt(storedHuge, 10);
      if (!isNaN(parsed) && parsed > 0) {
        newHuge = parsed;
        setHugeThreshold(parsed);
      }
    }

    // If we loaded different values, update the backend
    if (newLarge !== currentThresholds.large || newHuge !== currentThresholds.huge) {
      onUpdateThresholds(newLarge, newHuge);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync with external changes
  useEffect(() => {
    setLargeThreshold(currentThresholds.large);
    setHugeThreshold(currentThresholds.huge);
  }, [currentThresholds]);

  const handleSave = useCallback(() => {
    // Validate thresholds
    const validLarge = Math.max(1, largeThreshold);
    const validHuge = Math.max(validLarge, hugeThreshold);

    // Save to localStorage
    localStorage.setItem(STORAGE_KEY_LARGE, validLarge.toString());
    localStorage.setItem(STORAGE_KEY_HUGE, validHuge.toString());

    // Update backend
    onUpdateThresholds(validLarge, validHuge);

    setIsOpen(false);
  }, [largeThreshold, hugeThreshold, onUpdateThresholds]);

  const handleCancel = useCallback(() => {
    // Reset to current values
    setLargeThreshold(currentThresholds.large);
    setHugeThreshold(currentThresholds.huge);
    setIsOpen(false);
  }, [currentThresholds]);

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1 px-2 py-1 text-xs text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded transition-colors"
        title="Large Order Settings"
      >
        <Settings size={14} />
        <span>Wall Detection</span>
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-1 z-50 bg-gray-900 border border-gray-700 rounded-lg shadow-lg p-4 min-w-[280px]">
          <h3 className="text-sm font-semibold text-gray-200 mb-3">
            Large Order Thresholds
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1">
                Large Order (shares)
              </label>
              <input
                type="number"
                value={largeThreshold}
                onChange={(e) => setLargeThreshold(parseInt(e.target.value, 10) || 0)}
                min={1}
                step={1000}
                className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-sm text-green-400 focus:border-green-500 focus:outline-none"
              />
              <p className="text-xs text-gray-500 mt-0.5">
                Triggers bright color (default: 10,000)
              </p>
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1">
                Huge Order (shares)
              </label>
              <input
                type="number"
                value={hugeThreshold}
                onChange={(e) => setHugeThreshold(parseInt(e.target.value, 10) || 0)}
                min={largeThreshold}
                step={1000}
                className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-sm text-green-400 focus:border-green-500 focus:outline-none"
              />
              <p className="text-xs text-gray-500 mt-0.5">
                Triggers glow + wall alert (default: 20,000)
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <button
              onClick={handleCancel}
              className="px-3 py-1 text-xs text-gray-400 hover:text-gray-200 border border-gray-600 rounded hover:bg-gray-800 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-3 py-1 text-xs text-black bg-green-500 rounded hover:bg-green-400 transition-colors font-medium"
            >
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
