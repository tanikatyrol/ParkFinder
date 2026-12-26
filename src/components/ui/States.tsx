"use client";

import { LoaderCircle } from "lucide-react";
import { useT } from "@/lib/i18n/store";
import { Parky, type Mood } from "../brand/Parky";
import { Button } from "./Button";

export function EmptyState({
  mood,
  title,
  children,
  action,
  className = "",
}: {
  mood: Mood;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center px-6 py-8 text-center ${className}`}>
      <Parky mood={mood} className="mb-4 h-36 w-40 animate-pop" />
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      {children && <p className="mt-1.5 max-w-xs text-text-secondary">{children}</p>}
      {action && <div className="mt-5 w-full max-w-sm">{action}</div>}
    </div>
  );
}

/** Parky on his way: for a whole screen that's still loading. */
export function Spinner({ label }: { label?: string }) {
  const t = useT();
  const text = label ?? t("common.loading");
  return (
    <div role="status" className="flex animate-fade flex-col items-center justify-center gap-2 py-14 text-text-secondary">
      <Parky mood="loading" className="h-28 w-32" />
      <span className="text-sm font-semibold">{text}</span>
    </div>
  );
}

/** A small spinning icon, for inside a line of text or a tile. */
export function SmallSpinner({ className = "size-5", label }: { className?: string; label?: string }) {
  return <LoaderCircle aria-hidden={label ? undefined : true} aria-label={label} className={`animate-spin text-link ${className}`} />;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-10 text-center">
      <Parky mood="confused" className="mb-4 h-36 w-40" />
      <h2 className="text-lg font-bold">Something went wrong</h2>
      <p className="mt-1.5 max-w-xs text-text-secondary">{message}</p>
      {onRetry && (
        <Button className="mt-5 min-w-40" onClick={onRetry}>
          {t("common.tryAgain")}
        </Button>
      )}
    </div>
  );
}

/** Placeholder shapes shown while records load. */
export function CardSkeleton({ className = "h-28" }: { className?: string }) {
  return (
    <div aria-hidden className={`shimmer flex gap-4 rounded-card border border-border bg-card p-4 ${className}`}>
      <div className="aspect-square h-full max-h-20 shrink-0 rounded-2xl bg-background" />
      <div className="flex-1 space-y-2.5 pt-1.5">
        <div className="h-3.5 w-2/3 rounded-full bg-background" />
        <div className="h-3 w-2/5 rounded-full bg-background" />
        <div className="h-6 w-1/2 rounded-lg bg-background" />
      </div>
    </div>
  );
}
