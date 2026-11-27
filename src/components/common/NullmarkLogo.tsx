interface NullmarkLogoProps {
  compact?: boolean;
}

/**
 * Original Nullmark geometric mark: a crisp interruption/redaction bar bisecting
 * a horizontal data rule between two precision brackets.
 */
export function NullmarkLogo({ compact = false }: NullmarkLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="20"
          height="20"
          rx="4"
          stroke="var(--nm-border-strong)"
          strokeWidth="1.5"
          fill="var(--nm-bg-elevated)"
        />
        <path
          d="M6.5 8V16M17.5 8V16"
          stroke="var(--nm-fg-muted)"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
        <rect x="9" y="10.25" width="6" height="3.5" rx="0.75" fill="var(--nm-accent)" />
      </svg>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-[20px] tracking-tight text-[var(--nm-fg)] leading-none">
            Nullmark
          </span>
          <span className="text-[9px] font-mono-code uppercase tracking-[0.16em] text-[var(--nm-accent)] mt-1">
            Private Edition
          </span>
        </div>
      )}
    </div>
  );
}
