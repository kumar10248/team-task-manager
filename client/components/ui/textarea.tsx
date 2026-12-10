import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border border-[var(--tf-glass-edge)] bg-[var(--tf-glass-subtle)] px-3 py-2 text-base text-ink shadow-[var(--tf-glass-highlight)] backdrop-blur-sm transition-colors outline-none placeholder:text-slate-400 focus-visible:border-ring focus-visible:bg-[var(--tf-glass-elevated)] focus-visible:ring-3 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:bg-page disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
