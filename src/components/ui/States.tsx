import { LoaderCircle, TriangleAlert } from "lucide-react";
import { Button } from "./Button";

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-4 grid size-16 place-items-center rounded-3xl bg-primary/10 text-primary">
        <Icon aria-hidden className="size-8" />
      </div>
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      {children && <p className="mt-1.5 max-w-xs text-text-secondary">{children}</p>}
      {action && <div className="mt-5 w-full">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 py-16 text-text-secondary">
      <LoaderCircle aria-hidden className="size-8 animate-spin text-primary" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 grid size-16 place-items-center rounded-3xl bg-error/10 text-error">
        <TriangleAlert aria-hidden className="size-8" />
      </div>
      <h2 className="text-lg font-bold">Something went wrong</h2>
      <p className="mt-1.5 max-w-xs text-text-secondary">{message}</p>
      {onRetry && (
        <Button className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** Placeholder blocks shown while records load. */
export function CardSkeleton({ className = "h-28" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-3xl border border-border-subtle bg-card ${className}`} />;
}
