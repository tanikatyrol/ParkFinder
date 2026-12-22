import { LoaderCircle } from "lucide-react";

type Variant = "primary" | "secondary" | "soft" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

// Yellow for the main action, a yellow tint for supporting ones, charcoal for the rest, red for deleting.
const variants: Record<Variant, string> = {
  primary: "bg-primary text-on-primary not-disabled:hover:bg-primary-hover not-disabled:active:bg-primary-hover",
  secondary: "bg-elevated text-text ring-1 ring-border not-disabled:hover:ring-primary/60 not-disabled:active:bg-card",
  soft: "bg-primary/10 text-primary ring-1 ring-primary/30 not-disabled:hover:bg-primary/20 not-disabled:active:bg-primary/25",
  ghost:
    "text-text-secondary not-disabled:hover:bg-elevated not-disabled:hover:text-primary not-disabled:active:bg-elevated",
  danger: "bg-error/10 text-error ring-1 ring-error/40 not-disabled:hover:bg-error/20 not-disabled:active:bg-error/25",
};

const sizes: Record<Size, string> = {
  sm: "min-h-11 rounded-xl px-3.5 text-sm",
  md: "min-h-12 rounded-2xl px-5 text-[0.95rem]",
  lg: "min-h-15 rounded-2xl px-6 text-lg",
};

// Disabled buttons turn grey; loading ones keep their colour and show a spinner.
const states =
  "transition duration-150 not-disabled:active:scale-[0.98] aria-busy:opacity-75 disabled:not-aria-busy:bg-elevated disabled:not-aria-busy:text-text-muted disabled:not-aria-busy:ring-1 disabled:not-aria-busy:ring-border-subtle";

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
