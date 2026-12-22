"use client";

import { ChevronLeft, History, House, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/", label: "Home", icon: House },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

function BottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/85 pb-safe backdrop-blur-xl">
      <ul className="mx-auto grid max-w-lg grid-cols-3">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors ${active ? "text-accent" : "text-muted"}`}
              >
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

/** Page frame: centred phone-width column, optional header and bottom tabs. */
export function Screen({
  children,
  header,
  nav = true,
}: {
  children: React.ReactNode;
  header?: React.ReactNode;
  nav?: boolean;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
      {header}
      <main className={`flex-1 animate-rise px-4 ${nav ? "pb-28" : "pb-8"}`}>{children}</main>
      {nav && <BottomNav />}
    </div>
  );
}

export function TopBar({
  title,
  backHref = "/",
  action,
}: {
  title: string;
  backHref?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-10 grid grid-cols-[3rem_1fr_3rem] items-center bg-canvas/85 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 backdrop-blur-xl">
      <Link
        href={backHref}
        aria-label="Back"
        className="grid size-11 place-items-center rounded-full bg-white text-ink shadow-card"
      >
        <ChevronLeft aria-hidden className="size-6" />
      </Link>
      <h1 className="truncate text-center text-lg font-bold tracking-tight">{title}</h1>
      <div className="flex justify-end">{action}</div>
    </header>
  );
}
