import { BrainCircuit } from 'lucide-react';

interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="w-8 h-8 rounded-full studymate-btn-primary flex items-center justify-center shrink-0">
        <BrainCircuit className="w-4 h-4" strokeWidth={2} />
      </div>
      {!compact && (
        <span
          className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2] whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          StudyMate <span className="text-[#9E1C3C] dark:text-[#F0AE89]">AI</span>
        </span>
      )}
    </div>
  );
}
