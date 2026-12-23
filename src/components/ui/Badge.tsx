const tones = {
  neutral: "bg-background text-text",
  blue: "bg-blue-light text-primary-hover",
  success: "bg-success/12 text-success-ink",
  warning: "bg-warning/15 text-warning-ink",
  error: "bg-error/12 text-error-ink",
  navy: "bg-navy text-white",
};

export type BadgeTone = keyof typeof tones;

export function Badge({
  tone = "neutral",
  className = "",
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs leading-none font-semibold ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}
