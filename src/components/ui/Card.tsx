export function Card({ className = "", children, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-3xl border border-border-subtle bg-card p-5 ${className}`} {...props}>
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
      <h2 className="flex items-center gap-2 text-[0.95rem] font-semibold">
        {Icon && <Icon aria-hidden className="size-4.5 text-primary" />}
        {children}
      </h2>
      {action}
    </div>
  );
}
