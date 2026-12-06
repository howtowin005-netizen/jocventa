import React from 'react';

type LogoSize = 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<LogoSize, string> = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-12 w-12',
};

export function JocventaLogo({
  size = 'md',
  showText = false,
  text = 'Jocventa',
  className = '',
  textClassName = '',
}: {
  size?: LogoSize;
  showText?: boolean;
  text?: string;
  className?: string;
  textClassName?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <img
        src="/assets/jocventa-logo-symbol.png"
        alt="Jocventa logo"
        referrerPolicy="no-referrer"
        className={`${SIZE_CLASSES[size]} shrink-0 object-contain select-none drop-shadow-[0_1px_4px_rgba(88,28,135,0.22)] dark:drop-shadow-[0_0_10px_rgba(168,85,247,0.34)]`}
      />
      {showText && (
        <span
          className={`font-display font-bold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap ${
            size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-base' : 'text-lg'
          } ${textClassName}`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
