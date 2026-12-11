import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/25 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "border-primary bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_2px_10px_rgba(37,71,208,0.18)] hover:border-brand-hover hover:bg-brand-hover",
        outline:
          "border-[var(--tf-glass-edge)] bg-[var(--tf-glass-subtle)] text-ink shadow-[var(--tf-glass-highlight)] backdrop-blur-sm hover:border-[var(--color-border-strong)] hover:bg-[var(--tf-glass-elevated)] aria-expanded:bg-[var(--tf-glass-elevated)]",
        secondary:
          "border-[var(--tf-glass-edge)] bg-[var(--tf-glass-subtle)] text-ink shadow-[var(--tf-glass-highlight)] backdrop-blur-sm hover:border-[var(--color-border-strong)] hover:bg-[var(--tf-glass-elevated)] aria-expanded:bg-[var(--tf-glass-elevated)]",
        ghost:
          "text-ink hover:bg-[var(--tf-glass-subtle)] hover:backdrop-blur-sm aria-expanded:bg-[var(--tf-glass-subtle)]",
        destructive:
          "border-danger bg-danger text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_10px_rgba(220,38,38,0.18)] hover:border-red-700 hover:bg-red-700",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-10 gap-2 px-5 text-[1rem] has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        xs: "h-7 gap-1 rounded-[min(var(--radius-md),0.7143rem)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-[min(var(--radius-md),0.8571rem)] px-3 text-[0.9286rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-5 text-[1rem] has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-9",
        "icon-xs":
          "size-7 rounded-[min(var(--radius-md),0.7143rem)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 rounded-[min(var(--radius-md),0.8571rem)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  render,
  nativeButton,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      render={render}
      // When rendered as another element (e.g. <Link>/<a>), it is not a native
      // <button>. Callers can still pass nativeButton explicitly to override.
      nativeButton={nativeButton ?? !render}
      {...props}
    />
  )
}

export { Button, buttonVariants }
