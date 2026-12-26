"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { iconButtonClass } from "../ui/Button";

const widths = {
  /** Lists and record pages. */
  narrow: "max-w-lg rail:max-w-2xl",
  /** Pages that use two columns on large screens. */
  wide: "max-w-lg rail:max-lg:max-w-2xl lg:max-w-6xl",
  /** Forms read best as one narrow column. */
  form: "max-w-lg rail:max-w-xl",
};

/** Page frame: a centred column with an optional header, clear of the main navigation. */
export function Screen({
  children,
  header,
  nav = true,
  width = "narrow",
}: {
  children: React.ReactNode;
  header?: React.ReactNode;
  /** Leave room for the main navigation; forms don't show it. */
  nav?: boolean;
  width?: keyof typeof widths;
}) {
  return (
    <div className={nav ? "rail:max-lg:pl-24 lg:pl-60" : undefined}>
      <div className={`mx-auto flex min-h-dvh w-full flex-col ${widths[width]}`}>
        {header}
        <main className={`flex-1 animate-page px-4 ${nav ? "pb-28 large-text:pb-32 rail:pb-10" : "pb-8"}`}>{children}</main>
      </div>
    </div>
  );
}

export function TopBar({
  title,
  backHref = "/",
  onBack,
  action,
}: {
  title: string;
  backHref?: string;
  /** Go back in history instead of following `backHref` (keeps search results). */
  onBack?: () => void;
  action?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center bg-background/85 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 backdrop-blur-xl">
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="Back" className={iconButtonClass}>
          <ChevronLeft aria-hidden className="size-6" />
        </button>
      ) : (
        <Link href={backHref} aria-label="Back" className={iconButtonClass}>
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
      )}
      <h1 className="line-clamp-2 min-w-0 text-center text-[1.05rem] leading-tight font-bold tracking-tight">{title}</h1>
      <div className="flex justify-end">{action}</div>
    </header>
  );
}

/** A large page heading for the top-level screens. */
export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex items-end justify-between gap-3 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-3 lg:pt-8">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="text-text-secondary">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
