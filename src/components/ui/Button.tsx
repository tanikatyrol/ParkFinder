import { LoaderCircle } from "lucide-react";

type Variant = "primary" | "secondary" | "soft" | "ghost" | "danger" | "navy";
type Size = "sm" | "md" | "lg";

// Blue for the main action, a blue tint for supporting ones, white for the rest, red for deleting.
const variants: Record<Variant, string> = {
  primary:
    "bg-primary text-white shadow-[0_10px_20px_-10px_var(--color-blue)] not-disabled:hover:bg-primary-hover not-disabled:active:bg-primary-hover",
  secondary:
    "bg-card text-text ring-1 ring-border not-disabled:hover:ring-blue/50 not-disabled:hover:text-primary not-disabled:active:bg-blue-light",
  soft: "bg-blue-light text-primary not-disabled:hover:bg-blue/15 not-disabled:hover:text-primary-hover not-disabled:active:bg-blue/20 not-disabled:active:text-primary-hover",
  ghost:
    "text-text-secondary not-disabled:hover:bg-blue-light not-disabled:hover:text-primary not-disabled:active:bg-blue-light",
  danger: "bg-error/10 text-error-ink not-disabled:hover:bg-error/15 not-disabled:active:bg-error/20",
  navy: "bg-navy text-white not-disabled:hover:bg-text not-disabled:active:bg-text",
};

const sizes: Record<Size, string> = {
  sm: "min-h-11 rounded-xl px-3.5 text-sm",
  md: "min-h-12 rounded-2xl px-5 text-[0.95rem]",
  lg: "min-h-14 rounded-2xl px-6 text-lg",
};

// Disabled buttons turn grey; loading ones keep their colour and show a spinner.
const states =
  "transition duration-150 ease-out not-disabled:active:scale-[0.97] aria-busy:opacity-80 disabled:not-aria-busy:bg-border disabled:not-aria-busy:text-text-secondary disabled:not-aria-busy:shadow-none disabled:not-aria-busy:ring-0";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `inline-flex select-none items-center justify-center gap-2 font-semibold ${states} ${variants[variant]} ${sizes[size]} ${extra}`;
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

export function Button({ variant, size, loading, className, children, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
      {children}
    </button>
  );
}

/** A round white button holding only an icon; give it an aria-label. */
export const iconButtonClass =
  "grid size-11 shrink-0 place-items-center rounded-full bg-card text-text shadow-card ring-1 ring-border transition hover:text-primary hover:ring-blue/50 active:scale-95";
