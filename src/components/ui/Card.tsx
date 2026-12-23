export const cardClass = "rounded-card border border-border bg-card shadow-card";

export function Card({ className = "", children, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`${cardClass} p-5 ${className}`} {...props}>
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
      <h2 className="flex items-center gap-2.5 font-semibold">
        {Icon && (
          <span className="grid size-8 place-items-center rounded-[0.625rem] bg-blue-light text-primary">
            <Icon aria-hidden className="size-4.5" />
          </span>
        )}
        {children}
      </h2>
      {action}
    </div>
  );
}
