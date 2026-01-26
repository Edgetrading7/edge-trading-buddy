import { useState, useEffect, useCallback } from 'react';
import { Keyboard, X } from 'lucide-react';
import { KEYBOARD_SHORTCUTS } from '../hooks/useKeyboardShortcuts';

interface KeyboardShortcutsHelpProps {
  onToggleRef?: (toggle: () => void) => void;
}

export function KeyboardShortcutsHelp({ onToggleRef }: KeyboardShortcutsHelpProps) {
  const [isOpen, setIsOpen] = useState(false);

  const toggle = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  // Expose toggle function to parent via ref callback
  useEffect(() => {
    onToggleRef?.(toggle);
  }, [onToggleRef, toggle]);

  // Close on Escape when modal is open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <>
      {/* Help button */}
      <button
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-1.5 px-2 py-1.5 bg-gray-800 border border-gray-600 rounded text-gray-400 hover:bg-gray-700 hover:text-gray-300 transition-colors text-sm"
        title="Keyboard Shortcuts (?)"
      >
        <Keyboard className="w-4 h-4" />
        <span className="hidden sm:inline">Shortcuts</span>
      </button>

      {/* Modal backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50"
          onClick={() => setIsOpen(false)}
        >
          {/* Modal content */}
          <div
            className="bg-gray-900 border border-green-800 rounded-lg shadow-lg max-w-sm w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
              <div className="flex items-center gap-2">
                <Keyboard className="w-5 h-5 text-green-500" />
                <h2 className="text-lg font-semibold text-green-400">
                  Keyboard Shortcuts
                </h2>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 hover:bg-gray-700 rounded transition-colors text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Shortcuts list */}
            <div className="p-4">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-gray-500 text-xs uppercase">
                    <th className="pb-2">Key</th>
                    <th className="pb-2">Action</th>
                    <th className="pb-2">Context</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {KEYBOARD_SHORTCUTS.map((shortcut) => (
                    <tr key={shortcut.key} className="border-t border-gray-800">
                      <td className="py-2">
                        <kbd className="px-2 py-0.5 bg-gray-800 border border-gray-600 rounded text-green-400 font-mono text-xs">
                          {shortcut.key}
                        </kbd>
                      </td>
                      <td className="py-2 text-gray-300">{shortcut.description}</td>
                      <td className="py-2 text-gray-500 text-xs">{shortcut.context}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-gray-700 text-xs text-gray-500">
              Press <kbd className="px-1 py-0.5 bg-gray-800 rounded text-gray-400">Escape</kbd> or <kbd className="px-1 py-0.5 bg-gray-800 rounded text-gray-400">?</kbd> to close
            </div>
          </div>
        </div>
      )}
    </>
  );
}
