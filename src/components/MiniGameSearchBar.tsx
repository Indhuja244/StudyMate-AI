import { memo, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { SearchMiniGameStage } from './SearchMiniGameStage';

interface MiniGameSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel?: string;
  rightAction?: ReactNode;
  className?: string;
  compact?: boolean;
}

/**
 * Reusable pill-shaped translucent dark-burgundy search input with glowing
 * crimson & champagne-gold borders and animated mini-game characters inside.
 * Characters patrol continuously when idle and smoothly dock to edges on focus/typing.
 */
export const MiniGameSearchBar = memo(function MiniGameSearchBar({
  value,
  onChange,
  placeholder,
  ariaLabel,
  rightAction,
  className = '',
  compact = false,
}: MiniGameSearchBarProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <div
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
      className={`relative rounded-full studymate-minigame-search flex items-center gap-2 ${
        compact ? 'h-[50px] px-3.5' : 'h-[56px] px-4'
      } ${className}`}
    >
      <SearchMiniGameStage
        isFocused={isFocused}
        hasValue={value.length > 0}
        hasRightButton={Boolean(rightAction)}
      />
      <Search
        className={`relative z-20 studymate-search-icon w-4 h-4 text-[#F2D2A9]/80 shrink-0 pointer-events-none ${
          compact ? 'mb-1.5' : 'mb-2'
        }`}
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className={`relative z-20 flex-1 min-w-0 bg-transparent text-sm text-[#FFF8F1] placeholder:text-[#E8CBC1]/75 focus:outline-none ${
          compact ? 'pb-2 pt-0.5' : 'pb-2.5 pt-0.5'
        } ${rightAction ? 'pr-3' : 'pr-12'}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="relative z-20 w-6 h-6 mb-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#FCEBD7] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      )}
      {rightAction && <div className="relative z-20 shrink-0">{rightAction}</div>}
    </div>
  );
});
