"use client";

import { ChevronLeft, CircleParking, History, House, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/", label: "Home", icon: House, also: [] as string[] },
  { href: "/parking", label: "Car parks", icon: CircleParking, also: ["/carpark"] },
  { href: "/history", label: "History", icon: History, also: ["/session"] },
  { href: "/settings", label: "Settings", icon: Settings, also: [] },
];

/** Bottom tabs on phones; a side rail on tablets, desktops and phones held sideways. */
function MainNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 pb-safe backdrop-blur-xl rail:inset-y-0 rail:right-auto rail:w-24 rail:border-t-0 rail:border-r rail:pb-0 rail:pl-[env(safe-area-inset-left)]"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4 rail:flex rail:h-full rail:flex-col rail:justify-center rail:gap-1 rail:px-2">
        {tabs.map(({ href, label, icon: Icon, also }) => {
          const active = pathname === href || also.includes(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors hover:text-primary rail:rounded-2xl ${active ? "text-primary rail:bg-primary/10" : "text-text rail:hover:bg-elevated"}`}
              >
                {/* Marks the section you are in: above the tab, or beside it on the side rail. */}
                {active && (
                  <span
                    aria-hidden
                    className="absolute top-0 h-[3px] w-10 rounded-b-full bg-primary rail:top-1/2 rail:left-0 rail:h-8 rail:w-[3px] rail:-translate-y-1/2 rail:rounded-r-full rail:rounded-bl-none"
                  />
                )}
                <Icon aria-hidden className="size-6" strokeWidth={active ? 2.4 : 2} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const widths = {
  /** Lists and record pages. */
  narrow: "max-w-lg rail:max-w-2xl",
  /** Pages that use two columns on large screens. */
  wide: "max-w-lg rail:max-lg:max-w-2xl lg:max-w-6xl",
  /** Forms read best as one narrow column. */
  form: "max-w-lg rail:max-w-xl",
};

/** Page frame: a centred column, optional header and the main navigation. */
export function Screen({
  children,
  header,
  nav = true,
  width = "narrow",
}: {
  children: React.ReactNode;
  header?: React.ReactNode;
  nav?: boolean;
  width?: keyof typeof widths;
}) {
  return (
    <div className={nav ? "rail:pl-24" : undefined}>
      <div className={`mx-auto flex min-h-dvh w-full flex-col ${widths[width]}`}>
        {header}
        <main className={`flex-1 animate-rise px-4 ${nav ? "pb-28 rail:pb-8" : "pb-8"}`}>{children}</main>
      </div>
      {nav && <MainNav />}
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
  const back =
    "grid size-11 place-items-center rounded-full border border-border bg-card transition-colors hover:border-primary hover:text-primary";
  return (
    <header className="sticky top-0 z-10 grid grid-cols-[3rem_1fr_3rem] items-center bg-background/90 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 backdrop-blur-xl">
      {onBack ? (
        <button type="button" onClick={onBack} aria-label="Back" className={back}>
          <ChevronLeft aria-hidden className="size-6" />
        </button>
      ) : (
        <Link href={backHref} aria-label="Back" className={back}>
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
      )}
      <h1 className="truncate text-center text-lg font-bold tracking-tight">{title}</h1>
      <div className="flex justify-end">{action}</div>
    </header>
  );
}

/** A large page heading for the top-level screens. */
export function PageHeader({ title, subtitle }: { title: string; subtitle?: React.ReactNode }) {
  return (
    <header className="px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-3">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {subtitle && <p className="text-text-secondary">{subtitle}</p>}
    </header>
  );
}
