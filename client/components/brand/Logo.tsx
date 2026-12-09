import { cn } from '@/lib/utils';

type LogoProps = {
  /** Size of the square mark in px. Wordmark scales with it. */
  size?: number;
  /** `light` = dark heading wordmark on light surfaces; `dark` = white wordmark on dark surfaces; `auto` = adapts to light/dark theme. */
  tone?: 'light' | 'dark' | 'auto';
  /** Hide the "Karyoflow" wordmark and show only the mark. */
  markOnly?: boolean;
  className?: string;
};

/** Karyoflow logo mark: rounded primary square with a white "K". */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <rect width="32" height="32" rx="7" fill="var(--color-primary)" />
      <path
        d="M11.5 8.5v15M20.5 8.5l-7.25 7.5 7.75 7.5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Logo({ size = 28, tone = 'light', markOnly = false, className }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      {!markOnly && (
        <span
          className="font-semibold leading-none tracking-[-0.01em]"
          style={{
            fontSize: Math.round(size * 0.64),
            color: tone === 'dark' ? '#FFFFFF' : 'var(--color-heading)',
          }}
        >
          Karyoflow
        </span>
      )}
    </span>
  );
}
