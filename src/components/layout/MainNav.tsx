"use client";

import { History, House, type LucideIcon, Map as MapIcon, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MessageKey } from "@/lib/i18n/messages";
import { useT } from "@/lib/i18n/store";
import { Logo, LogoMark } from "../brand/Logo";

const ITEMS: { href: string; label: MessageKey; icon: LucideIcon; also: string[] }[] = [
  { href: "/", label: "nav.home", icon: House, also: ["/find", "/join"] },
  { href: "/parking", label: "nav.carParks", icon: MapIcon, also: ["/carpark"] },
  { href: "/history", label: "nav.history", icon: History, also: ["/session"] },
  { href: "/settings", label: "nav.settings", icon: Settings, also: ["/vehicles", "/vehicle", "/admin"] },
];

/** Screens that are part of the main app; forms and sign-in screens have no navigation. */
const SCREENS = ITEMS.flatMap((item) => [item.href, ...item.also]);

// Tailwind sorts the custom "rail" variant after "lg", so anything that differs
// between the two is written as "rail:max-lg:" here.

/**
 * Navy tabs along the bottom on phones, with "save" in the middle; a side bar
 * on tablets, desktops and phones held sideways. It stays put between pages,
 * so the highlight slides to where you are.
 */
export function MainNav() {
  const pathname = usePathname();
  const t = useT();
  if (!SCREENS.includes(pathname)) return null;
  const active = ITEMS.findIndex((item) => item.href === pathname || item.also.includes(pathname));

  const link = ({ href, label, icon: Icon }: (typeof ITEMS)[number], index: number) => {
    const on = index === active;
    return (
      <li key={href} className="rail:w-full">
        <Link
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className={`relative z-10 flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] leading-tight font-semibold transition-colors large-text:h-[4.5rem] rail:rounded-2xl lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-[0.95rem] large-text:lg:h-14 ${on ? "text-white" : "text-navy-muted hover:text-white"}`}
        >
          <Icon aria-hidden className="size-[1.375rem] lg:size-5" strokeWidth={on ? 2.4 : 2} />
          {t(label)}
        </Link>
      </li>
    );
  };

  const save = (
    <Link
      href="/"
      aria-label={t("nav.saveWhere")}
      className="flex flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold text-white lg:flex-row lg:gap-2 lg:text-[0.95rem]"
    >
      <span className="grid size-10 place-items-center rounded-full bg-blue shadow-[0_8px_18px_-6px_var(--color-blue)] transition active:scale-90 lg:size-6 lg:bg-transparent lg:shadow-none">
        <Plus aria-hidden className="size-6 lg:size-5" strokeWidth={2.6} />
      </span>
      <span className="rail:max-lg:sr-only">
        {t("nav.save")}<span className="hidden lg:inline">{t("nav.whereIParked")}</span>
      </span>
    </Link>
  );

  return (
    <nav
      aria-label={t("nav.main")}
      className="fixed inset-x-0 bottom-0 z-30 rounded-t-[1.5rem] bg-navy pb-safe shadow-[0_-10px_30px_-18px_rgb(20_45_78/0.55)] [view-transition-name:main-nav] rail:inset-y-0 rail:right-auto rail:flex rail:flex-col rail:rounded-none rail:pb-0 rail:pl-[env(safe-area-inset-left)] rail:max-lg:w-24 lg:w-60"
    >
      <Link href="/" aria-label={t("nav.parkfinderHome")} className="hidden shrink-0 rail:flex rail:pt-6 rail:max-lg:justify-center lg:justify-start lg:px-6 [@media(max-height:32rem)]:hidden!">
        <span className="lg:hidden">
          <LogoMark />
        </span>
        <span className="hidden lg:inline">
          <Logo onDark />
        </span>
      </Link>

      {/* Phones: five slots with "save" in the middle. */}
      <div className="relative mx-auto max-w-lg px-2 rail:hidden">
        {active >= 0 && (
          <span
            aria-hidden
            className="absolute top-[0.55rem] left-2 flex w-[calc((100%-1rem)/5)] justify-center transition-transform duration-300 ease-out-soft"
            style={{ transform: `translateX(${(active < 2 ? active : active + 1) * 100}%)` }}
          >
            <span className="h-7 w-14 rounded-full bg-blue" />
          </span>
        )}
        <ul className="grid grid-cols-5">
          {ITEMS.slice(0, 2).map(link)}
          <li className="grid h-16 place-items-center large-text:h-[4.5rem]">{save}</li>
          {ITEMS.slice(2).map((item, i) => link(item, i + 2))}
        </ul>
      </div>

      {/* Larger screens: a column with "save" at the top. */}
      <div className="hidden flex-1 flex-col justify-center gap-3 px-2 rail:flex lg:justify-start lg:px-3 lg:pt-8">
        <div className="flex justify-center lg:mb-2 lg:min-h-12 lg:rounded-2xl lg:bg-blue lg:transition lg:hover:brightness-110">
          {save}
        </div>
        <div className="relative">
          {active >= 0 && (
            <span
              aria-hidden
              className="absolute inset-x-0 top-0 h-16 rounded-2xl bg-white/12 transition-transform duration-300 ease-out-soft lg:h-12"
              style={{ transform: `translateY(calc(${active} * (100% + 0.25rem)))` }}
            />
          )}
          <ul className="flex flex-col gap-1">{ITEMS.map(link)}</ul>
        </div>
      </div>

      <p className="hidden px-6 pb-6 text-xs text-navy-muted lg:block">{t("common.neverForget")}</p>
    </nav>
  );
}
