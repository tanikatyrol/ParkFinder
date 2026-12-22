import { LoaderCircle } from "lucide-react";

type Variant = "primary" | "accent" | "secondary" | "soft" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-navy-900 text-white hover:bg-navy-800",
  accent: "bg-accent text-white shadow-accent hover:bg-accent-600",
  secondary: "bg-white text-ink shadow-card ring-1 ring-line hover:bg-navy-50",
  soft: "bg-accent-50 text-accent-600 hover:bg-accent-100",
  ghost: "text-muted hover:bg-navy-50 hover:text-ink",
  danger: "bg-red-50 text-red-700 hover:bg-red-100",
};

const sizes: Record<Size, string> = {
  sm: "min-h-11 rounded-xl px-3.5 text-sm",
  md: "min-h-12 rounded-2xl px-5 text-[0.95rem]",
  lg: "min-h-15 rounded-2xl px-6 text-lg",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `inline-flex select-none items-center justify-center gap-2 font-semibold transition duration-200 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 ${variants[variant]} ${sizes[size]} ${extra}`;
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

export function Button({ variant, size, loading, className, children, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...props}>
      {loading && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
      {children}
    </button>
  );
}
