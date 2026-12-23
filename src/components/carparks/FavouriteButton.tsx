"use client";

import { Star } from "lucide-react";
import { carParkTitle } from "@/lib/carparks/describe";
import type { CarPark } from "@/lib/carparks/types";
import { useParking } from "../providers/ParkingProvider";
import { useToast } from "../ui/Toast";

/** Saves a car park to this phone. */
export function FavouriteButton({ carPark, className = "" }: { carPark: CarPark; className?: string }) {
  const { favourites, setFavourite } = useParking();
  const toast = useToast();
  const saved = favourites.some((f) => f.carPark.id === carPark.id);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Save ${carParkTitle(carPark)}`}
      onClick={async () => {
        try {
          await setFavourite(carPark, !saved);
          toast(saved ? "Removed from saved car parks" : "Car park saved");
        } catch (error) {
          toast((error as Error).message, "error");
        }
      }}
      className={`grid size-11 shrink-0 place-items-center rounded-full transition hover:bg-blue-light hover:text-primary active:scale-90 ${saved ? "text-primary" : "text-secondary"} ${className}`}
    >
      {/* Remounts when saved, so the star pops. */}
      <Star key={String(saved)} aria-hidden className={`size-5.5 ${saved ? "animate-pop" : ""}`} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
