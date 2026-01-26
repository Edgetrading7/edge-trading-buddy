import { Volume2, VolumeX, Volume1 } from 'lucide-react';

interface AudioControlsProps {
  isEnabled: boolean;
  isMuted: boolean;
  volume: number;
  onEnableAudio: () => void;
  onToggleMute: () => void;
  onVolumeChange: (volume: number) => void;
}

export function AudioControls({
  isEnabled,
  isMuted,
  volume,
  onEnableAudio,
  onToggleMute,
  onVolumeChange,
}: AudioControlsProps) {
  // Get the appropriate volume icon
  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  if (!isEnabled) {
    return (
      <button
        onClick={onEnableAudio}
        className="flex items-center gap-2 px-3 py-1.5 bg-green-900/50 border border-green-600 rounded text-green-400 hover:bg-green-900/70 transition-colors text-sm"
      >
        <Volume2 className="w-4 h-4" />
        <span>Enable Audio</span>
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {/* Mute toggle button */}
      <button
        onClick={onToggleMute}
        className={`p-1.5 rounded transition-colors ${
          isMuted
            ? 'bg-red-900/50 border border-red-600 text-red-400 hover:bg-red-900/70'
            : 'bg-gray-800 border border-gray-600 text-gray-300 hover:bg-gray-700'
        }`}
        title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
      >
        <VolumeIcon className="w-4 h-4" />
      </button>

      {/* Volume slider */}
      <input
        type="range"
        min="0"
        max="1"
        step="0.1"
        value={isMuted ? 0 : volume}
        onChange={(e) => {
          const newVolume = parseFloat(e.target.value);
          onVolumeChange(newVolume);
          // Auto-unmute if adjusting volume from 0
          if (newVolume > 0 && isMuted) {
            onToggleMute();
          }
        }}
        className="w-20 h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
        title={`Volume: ${Math.round(volume * 100)}%`}
      />

      {/* Volume percentage display */}
      <span className="text-xs text-gray-500 w-8">
        {isMuted ? '0%' : `${Math.round(volume * 100)}%`}
      </span>
    </div>
  );
}
