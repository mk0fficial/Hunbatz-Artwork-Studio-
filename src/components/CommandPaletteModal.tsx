import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, X, Command, CornerDownLeft } from 'lucide-react';
import { StudioCommand, filterStudioCommands } from '../utils/commandRegistry';
import { MayanCornerBrackets } from './MayanDecorations';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  commands: StudioCommand[];
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  commands,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => filterStudioCommands(commands, query), [commands, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const target = filtered[selectedIndex];
        if (target) {
          target.action();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-3 sm:px-6 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl mayan-panel rounded-2xl overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.95)] border border-[#b89058]/50 flex flex-col max-h-[74vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <MayanCornerBrackets size={14} color="#b89058" />

        {/* Search Input Header */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#2c3532] bg-[#0c100f]">
          <Search size={17} className="text-[#5fd3ad] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools, 3D Relight, GPU filters, workspace modes..."
            className="flex-1 bg-transparent text-sm text-[#f2fbf7] placeholder-[#9e9484]/70 focus:outline-none"
            aria-label="Command Palette Search"
          />
          <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-[#e6c699]/70">
            ESC
          </span>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-[#9e9484] hover:text-white cursor-pointer"
            title="Close Command Palette"
          >
            <X size={15} />
          </button>
        </div>

        {/* Command List */}
        <div className="flex-1 overflow-y-auto py-1.5 px-2 flex flex-col gap-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#9e9484]">
              No matching studio commands for “{query}”.
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={cmd.id}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    cmd.action();
                    onClose();
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#164435]/85 border border-[#5fd3ad]/60 text-white shadow'
                      : 'border border-transparent text-[#e6c699] hover:bg-white/5'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold truncate">{cmd.title}</span>
                      <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-[#5fd3ad]/85 shrink-0">
                        {cmd.category}
                      </span>
                    </div>
                    {cmd.subtitle && (
                      <span className="text-[10px] text-white/55 truncate">{cmd.subtitle}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {cmd.shortcut && (
                      <span className="px-1.5 py-0.5 rounded bg-black/50 border border-[#b89058]/30 font-mono text-[10px] text-[#e6c699]">
                        {cmd.shortcut}
                      </span>
                    )}
                    {isSelected && <CornerDownLeft size={13} className="text-[#5fd3ad]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2 border-t border-[#2c3532] bg-[#0a0d0c] flex items-center justify-between text-[10px] text-[#9e9484] font-mono">
          <div className="flex items-center gap-2">
            <Command size={11} className="text-[#5fd3ad]" />
            <span>Hunbatz Command Palette</span>
          </div>
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Run</span>
          </div>
        </div>
      </div>
    </div>
  );
};
