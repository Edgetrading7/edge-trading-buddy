import { useState, useEffect, useCallback } from 'react';
import { Settings, X } from 'lucide-react';

// localStorage keys
const STORAGE_KEY_LARGE = 'edgeTrading_largeOrderThreshold';
const STORAGE_KEY_HUGE = 'edgeTrading_hugeOrderThreshold';
const STORAGE_KEY_ICEBERG_MIN_LEVELS = 'edgeTrading_icebergMinLevels';
const STORAGE_KEY_ICEBERG_GROWTH_RATIO = 'edgeTrading_icebergGrowthRatio';
const STORAGE_KEY_ICEBERG_MIN_VOLUME = 'edgeTrading_icebergMinVolume';
const STORAGE_KEY_MOMENTUM_T1 = 'edgeTrading_momentumThreshold1';
const STORAGE_KEY_MOMENTUM_T2 = 'edgeTrading_momentumThreshold2';
const STORAGE_KEY_MOMENTUM_T3 = 'edgeTrading_momentumThreshold3';

interface AlertSettingsProps {
  largeOrderThresholds: { large: number; huge: number };
  onUpdateLargeOrderThresholds: (large: number, huge: number) => void;
  stackedWallConfig: { minLevels: number; growthRatio: number; minVolume: number };
  onUpdateStackedWallConfig: (minLevels: number, growthRatio: number, minVolume: number) => void;
  momentumConfig: { threshold1: number; threshold2: number; threshold3: number };
  onUpdateMomentumConfig: (threshold1: number, threshold2: number, threshold3: number) => void;
}

export function AlertSettings({
  largeOrderThresholds,
  onUpdateLargeOrderThresholds,
  stackedWallConfig,
  onUpdateStackedWallConfig,
  momentumConfig,
  onUpdateMomentumConfig,
}: AlertSettingsProps) {
  const [isOpen, setIsOpen] = useState(false);

  // Large order thresholds
  const [largeThreshold, setLargeThreshold] = useState(largeOrderThresholds.large);
  const [hugeThreshold, setHugeThreshold] = useState(largeOrderThresholds.huge);

  // Iceberg detection parameters
  const [icebergMinLevels, setIcebergMinLevels] = useState(stackedWallConfig.minLevels);
  const [icebergGrowthRatio, setIcebergGrowthRatio] = useState(stackedWallConfig.growthRatio);
  const [icebergMinVolume, setIcebergMinVolume] = useState(stackedWallConfig.minVolume);

  // Momentum velocity thresholds
  const [momentumT1, setMomentumT1] = useState(momentumConfig.threshold1);
  const [momentumT2, setMomentumT2] = useState(momentumConfig.threshold2);
  const [momentumT3, setMomentumT3] = useState(momentumConfig.threshold3);

  // Load from localStorage on mount
  useEffect(() => {
    // Large order thresholds
    const storedLarge = localStorage.getItem(STORAGE_KEY_LARGE);
    const storedHuge = localStorage.getItem(STORAGE_KEY_HUGE);

    let newLarge = largeOrderThresholds.large;
    let newHuge = largeOrderThresholds.huge;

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

    if (newLarge !== largeOrderThresholds.large || newHuge !== largeOrderThresholds.huge) {
      onUpdateLargeOrderThresholds(newLarge, newHuge);
    }

    // Iceberg detection parameters
    const storedMinLevels = localStorage.getItem(STORAGE_KEY_ICEBERG_MIN_LEVELS);
    const storedGrowthRatio = localStorage.getItem(STORAGE_KEY_ICEBERG_GROWTH_RATIO);
    const storedMinVolume = localStorage.getItem(STORAGE_KEY_ICEBERG_MIN_VOLUME);

    let newMinLevels = stackedWallConfig.minLevels;
    let newGrowthRatio = stackedWallConfig.growthRatio;
    let newMinVolume = stackedWallConfig.minVolume;

    if (storedMinLevels) {
      const parsed = parseInt(storedMinLevels, 10);
      if (!isNaN(parsed) && parsed >= 2) {
        newMinLevels = parsed;
        setIcebergMinLevels(parsed);
      }
    }

    if (storedGrowthRatio) {
      const parsed = parseFloat(storedGrowthRatio);
      if (!isNaN(parsed) && parsed >= 1.0) {
        newGrowthRatio = parsed;
        setIcebergGrowthRatio(parsed);
      }
    }

    if (storedMinVolume) {
      const parsed = parseInt(storedMinVolume, 10);
      if (!isNaN(parsed) && parsed > 0) {
        newMinVolume = parsed;
        setIcebergMinVolume(parsed);
      }
    }

    if (
      newMinLevels !== stackedWallConfig.minLevels ||
      newGrowthRatio !== stackedWallConfig.growthRatio ||
      newMinVolume !== stackedWallConfig.minVolume
    ) {
      onUpdateStackedWallConfig(newMinLevels, newGrowthRatio, newMinVolume);
    }

    // Momentum velocity thresholds
    const storedT1 = localStorage.getItem(STORAGE_KEY_MOMENTUM_T1);
    const storedT2 = localStorage.getItem(STORAGE_KEY_MOMENTUM_T2);
    const storedT3 = localStorage.getItem(STORAGE_KEY_MOMENTUM_T3);

    let newT1 = momentumConfig.threshold1;
    let newT2 = momentumConfig.threshold2;
    let newT3 = momentumConfig.threshold3;

    if (storedT1) {
      const parsed = parseFloat(storedT1);
      if (!isNaN(parsed) && parsed > 0) {
        newT1 = parsed;
        setMomentumT1(parsed);
      }
    }

    if (storedT2) {
      const parsed = parseFloat(storedT2);
      if (!isNaN(parsed) && parsed > 0) {
        newT2 = parsed;
        setMomentumT2(parsed);
      }
    }

    if (storedT3) {
      const parsed = parseFloat(storedT3);
      if (!isNaN(parsed) && parsed > 0) {
        newT3 = parsed;
        setMomentumT3(parsed);
      }
    }

    if (
      newT1 !== momentumConfig.threshold1 ||
      newT2 !== momentumConfig.threshold2 ||
      newT3 !== momentumConfig.threshold3
    ) {
      onUpdateMomentumConfig(newT1, newT2, newT3);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync with external changes
  useEffect(() => {
    setLargeThreshold(largeOrderThresholds.large);
    setHugeThreshold(largeOrderThresholds.huge);
  }, [largeOrderThresholds]);

  useEffect(() => {
    setIcebergMinLevels(stackedWallConfig.minLevels);
    setIcebergGrowthRatio(stackedWallConfig.growthRatio);
    setIcebergMinVolume(stackedWallConfig.minVolume);
  }, [stackedWallConfig]);

  useEffect(() => {
    setMomentumT1(momentumConfig.threshold1);
    setMomentumT2(momentumConfig.threshold2);
    setMomentumT3(momentumConfig.threshold3);
  }, [momentumConfig]);

  const handleSave = useCallback(() => {
    // Validate and save large order thresholds
    const validLarge = Math.max(1, largeThreshold);
    const validHuge = Math.max(validLarge, hugeThreshold);

    localStorage.setItem(STORAGE_KEY_LARGE, validLarge.toString());
    localStorage.setItem(STORAGE_KEY_HUGE, validHuge.toString());
    onUpdateLargeOrderThresholds(validLarge, validHuge);

    // Validate and save iceberg detection parameters
    const validMinLevels = Math.max(2, icebergMinLevels);
    const validGrowthRatio = Math.max(1.0, icebergGrowthRatio);
    const validMinVolume = Math.max(1, icebergMinVolume);

    localStorage.setItem(STORAGE_KEY_ICEBERG_MIN_LEVELS, validMinLevels.toString());
    localStorage.setItem(STORAGE_KEY_ICEBERG_GROWTH_RATIO, validGrowthRatio.toString());
    localStorage.setItem(STORAGE_KEY_ICEBERG_MIN_VOLUME, validMinVolume.toString());
    onUpdateStackedWallConfig(validMinLevels, validGrowthRatio, validMinVolume);

    // Validate and save momentum velocity thresholds
    const validT1 = Math.max(0.1, momentumT1);
    const validT2 = Math.max(validT1, momentumT2);
    const validT3 = Math.max(validT2, momentumT3);

    localStorage.setItem(STORAGE_KEY_MOMENTUM_T1, validT1.toString());
    localStorage.setItem(STORAGE_KEY_MOMENTUM_T2, validT2.toString());
    localStorage.setItem(STORAGE_KEY_MOMENTUM_T3, validT3.toString());
    onUpdateMomentumConfig(validT1, validT2, validT3);

    setIsOpen(false);
  }, [
    largeThreshold,
    hugeThreshold,
    icebergMinLevels,
    icebergGrowthRatio,
    icebergMinVolume,
    momentumT1,
    momentumT2,
    momentumT3,
    onUpdateLargeOrderThresholds,
    onUpdateStackedWallConfig,
    onUpdateMomentumConfig,
  ]);

  const handleCancel = useCallback(() => {
    // Reset to current values
    setLargeThreshold(largeOrderThresholds.large);
    setHugeThreshold(largeOrderThresholds.huge);
    setIcebergMinLevels(stackedWallConfig.minLevels);
    setIcebergGrowthRatio(stackedWallConfig.growthRatio);
    setIcebergMinVolume(stackedWallConfig.minVolume);
    setMomentumT1(momentumConfig.threshold1);
    setMomentumT2(momentumConfig.threshold2);
    setMomentumT3(momentumConfig.threshold3);
    setIsOpen(false);
  }, [largeOrderThresholds, stackedWallConfig, momentumConfig]);

  const handleResetDefaults = useCallback(() => {
    // Reset to default values
    setLargeThreshold(10000);
    setHugeThreshold(20000);
    setIcebergMinLevels(3);
    setIcebergGrowthRatio(1.5);
    setIcebergMinVolume(5000);
    setMomentumT1(1.0);
    setMomentumT2(3.0);
    setMomentumT3(5.0);
  }, []);

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1 px-2 py-1 text-xs text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded transition-colors"
        title="Alert Threshold Settings"
      >
        <Settings size={14} />
        <span>Settings</span>
      </button>

      {isOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 z-40"
            onClick={handleCancel}
          />

          {/* Modal */}
          <div className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-50 bg-gray-900 border border-gray-700 rounded-lg shadow-2xl w-[480px] max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <h2 className="text-lg font-semibold text-gray-200">
                Alert Threshold Settings
              </h2>
              <button
                onClick={handleCancel}
                className="text-gray-400 hover:text-gray-200 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 space-y-6">
              {/* Large Order Detection */}
              <section>
                <h3 className="text-sm font-semibold text-green-400 mb-3 uppercase tracking-wide">
                  Large Order Detection
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      Large Order Threshold (shares)
                    </label>
                    <input
                      type="number"
                      value={largeThreshold}
                      onChange={(e) => setLargeThreshold(parseInt(e.target.value, 10) || 0)}
                      min={1}
                      step={1000}
                      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-green-400 focus:border-green-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">
                      Triggers bright color highlight (default: 10,000)
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      Huge Order Threshold (shares)
                    </label>
                    <input
                      type="number"
                      value={hugeThreshold}
                      onChange={(e) => setHugeThreshold(parseInt(e.target.value, 10) || 0)}
                      min={largeThreshold}
                      step={1000}
                      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-green-400 focus:border-green-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">
                      Triggers glow + wall alert (default: 20,000)
                    </p>
                  </div>
                </div>
              </section>

              {/* Iceberg Detection */}
              <section>
                <h3 className="text-sm font-semibold text-yellow-400 mb-3 uppercase tracking-wide">
                  Iceberg (Stacked Wall) Detection
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      Minimum Consecutive Levels
                    </label>
                    <input
                      type="number"
                      value={icebergMinLevels}
                      onChange={(e) => setIcebergMinLevels(parseInt(e.target.value, 10) || 2)}
                      min={2}
                      max={10}
                      step={1}
                      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-yellow-400 focus:border-yellow-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">
                      Number of levels needed to detect iceberg (default: 3)
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      Volume Growth Ratio
                    </label>
                    <input
                      type="number"
                      value={icebergGrowthRatio}
                      onChange={(e) => setIcebergGrowthRatio(parseFloat(e.target.value) || 1.0)}
                      min={1.0}
                      max={5.0}
                      step={0.1}
                      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-yellow-400 focus:border-yellow-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">
                      Each level must be this times larger than previous (default: 1.5x)
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      Minimum Volume Threshold (shares)
                    </label>
                    <input
                      type="number"
                      value={icebergMinVolume}
                      onChange={(e) => setIcebergMinVolume(parseInt(e.target.value, 10) || 0)}
                      min={1}
                      step={1000}
                      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-yellow-400 focus:border-yellow-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">
                      Minimum first-level volume to start detection (default: 5,000)
                    </p>
                  </div>
                </div>
              </section>

              {/* Momentum Chevron Thresholds */}
              <section>
                <h3 className="text-sm font-semibold text-cyan-400 mb-3 uppercase tracking-wide">
                  Momentum Chevron Velocity
                </h3>
                <p className="text-xs text-gray-500 mb-3">
                  Velocity thresholds (ticks/second) for chevron count display
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      1 Chevron Threshold
                    </label>
                    <input
                      type="number"
                      value={momentumT1}
                      onChange={(e) => setMomentumT1(parseFloat(e.target.value) || 0)}
                      min={0.1}
                      max={10}
                      step={0.1}
                      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-cyan-400 focus:border-cyan-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">
                      Minimum velocity for 1 chevron (default: 1.0 ticks/sec)
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      2 Chevrons Threshold
                    </label>
                    <input
                      type="number"
                      value={momentumT2}
                      onChange={(e) => setMomentumT2(parseFloat(e.target.value) || 0)}
                      min={momentumT1}
                      max={20}
                      step={0.5}
                      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-cyan-400 focus:border-cyan-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">
                      Minimum velocity for 2 chevrons (default: 3.0 ticks/sec)
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      3 Chevrons Threshold
                    </label>
                    <input
                      type="number"
                      value={momentumT3}
                      onChange={(e) => setMomentumT3(parseFloat(e.target.value) || 0)}
                      min={momentumT2}
                      max={30}
                      step={0.5}
                      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-cyan-400 focus:border-cyan-500 focus:outline-none"
                    />
                    <p className="text-xs text-gray-500 mt-0.5">
                      Minimum velocity for 3 chevrons (default: 5.0 ticks/sec)
                    </p>
                  </div>
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="flex justify-between items-center p-4 border-t border-gray-700">
              <button
                onClick={handleResetDefaults}
                className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition-colors"
              >
                Reset to Defaults
              </button>
              <div className="flex gap-2">
                <button
                  onClick={handleCancel}
                  className="px-4 py-1.5 text-xs text-gray-400 hover:text-gray-200 border border-gray-600 rounded hover:bg-gray-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-4 py-1.5 text-xs text-black bg-green-500 rounded hover:bg-green-400 transition-colors font-medium"
                >
                  Save Settings
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
