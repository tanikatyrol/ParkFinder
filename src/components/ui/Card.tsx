export function Card({ className = "", children, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-3xl bg-white p-5 shadow-card ${className}`} {...props}>
      {children}
    </section>
  );
}

export function CardTitle({
  icon: Icon,
  children,
  action,
}: {
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-[0.95rem] font-semibold text-ink">
        {Icon && <Icon aria-hidden className="size-4.5 text-accent" />}
        {children}
      </h2>
      {action}
    </div>
  );
}
