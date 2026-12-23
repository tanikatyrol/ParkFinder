"use client";

import { Navigation, X } from "lucide-react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useEffect, useRef, ViewTransition } from "react";
import { carParkHref, pointOf, type Hit } from "@/lib/carparks/data";
import { carParkSubtitle, carParkTitle } from "@/lib/carparks/describe";
import { searchMemory } from "@/lib/carparks/memory";
import { mapsLinks } from "@/lib/geo";
import { buttonClass } from "../ui/Button";
import { CarParkBadges, CarParkIcon, Distance } from "./CarParkItem";
import { FavouriteButton } from "./FavouriteButton";

/** The car park behind a tapped pin, over the bottom of the map. Swipe down or close to dismiss. */
export function CarParkPreview({
  hit: { carPark, metres },
  showDistance,
  morph,
  onClose,
}: {
  hit: Hit;
  showDistance: boolean;
  /** Carry the title over to the car park page. Off when the list shows it too. */
  morph: boolean;
  onClose: () => void;
}) {
  const { latitude, longitude } = pointOf(carPark);
  const links = mapsLinks(latitude, longitude, "driving");
  const subtitle = carParkSubtitle(carPark);
  const title = <span className="block">{carParkTitle(carPark)}</span>;
  const card = useRef<HTMLElement>(null);

  // On short screens the foot of the map is behind the tabs: bring the card into view.
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => card.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }), 350);
    return () => clearTimeout(timer);
  }, []);

  return (
    <m.section
      ref={card}
      aria-label="Selected car park"
      initial={{ y: 48, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 72, opacity: 0, transition: { duration: 0.2 } }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      drag="y"
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.7 }}
      onDragEnd={(_, info) => (info.offset.y > 60 || info.velocity.y > 500) && onClose()}
      className="absolute inset-x-2 bottom-6 z-20 scroll-mb-2 touch-none rounded-card border border-border bg-card p-3.5 pt-2 shadow-overlay lg:right-auto lg:bottom-8 lg:left-3 lg:w-[23rem]"
    >
      <div aria-hidden className="mx-auto mb-2 h-1 w-9 rounded-full bg-border lg:hidden" />
      <div className="flex items-start gap-3">
        <CarParkIcon carPark={carPark} className="size-11 max-[22rem]:hidden" />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 leading-snug font-bold wrap-break-word">
            {morph ? (
              <ViewTransition name={`carpark-${carPark.id}`} share="retitle" default="none">
                {title}
              </ViewTransition>
            ) : (
              title
            )}
          </h3>
          {subtitle && <p className="truncate text-sm text-text-secondary">{subtitle}</p>}
          {showDistance && <Distance metres={metres} />}
        </div>
        <div className="-mt-1.5 -mr-1.5 flex shrink-0">
          <FavouriteButton carPark={carPark} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="grid size-11 place-items-center rounded-full text-text-secondary transition hover:bg-blue-light hover:text-primary"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
      </div>
      <div className="mt-2">
        <CarParkBadges carPark={carPark} />
      </div>
      <div className="mt-3 grid grid-cols-[1.25fr_1fr_1fr] gap-2">
        <Link href={carParkHref(carPark)} onClick={() => (searchMemory.opened = carPark)} className={buttonClass("primary", "sm")}>
          Details
        </Link>
        <a href={links.google} target="_blank" rel="noreferrer" className={buttonClass("soft", "sm", "px-2!")} aria-label="Directions in Google Maps">
          <Navigation aria-hidden className="size-4" />
          Maps
        </a>
        <a href={links.waze} target="_blank" rel="noreferrer" className={buttonClass("soft", "sm", "px-2!")} aria-label="Directions in Waze">
          <Navigation aria-hidden className="size-4" />
          Waze
        </a>
      </div>
    </m.section>
  );
}
