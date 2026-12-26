"use client";

import { Bell, Camera, Car, ChevronLeft, CircleParking, Lock, MapPin, Navigation, WifiOff } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { config } from "@/lib/config";
import { useInstall } from "@/lib/install";
import { Logo } from "../brand/Logo";
import { Parky } from "../brand/Parky";
import { Button, iconButtonClass } from "../ui/Button";
import { cardClass } from "../ui/Card";

// Three.js is big, so the 3D Parky loads after the intro has appeared. The drawing is the placeholder and the fallback.
const ParkyScene3D = dynamic(() => import("../brand/ParkyScene3D").then((m) => m.ParkyScene3D), {
  ssr: false,
  loading: () => <Parky mood="welcome" className="size-56" />,
});

function WelcomeArt() {
  const pin = "absolute grid size-10 animate-pop place-items-center rounded-full text-lg font-extrabold shadow-raised ring-4 ring-card";
  return (
    <div className="relative grid size-64 place-items-center">
      <span aria-hidden className="absolute inset-0 rounded-full bg-blue-light" />
      <span aria-hidden className="absolute inset-8 rounded-full bg-card shadow-card" />
      <ParkyScene3D className="absolute inset-4" fallback={<Parky mood="welcome" className="relative size-56" />} />
      <span aria-hidden className={`${pin} top-3 left-3 bg-primary text-white`}>P</span>
      <span aria-hidden className={`${pin} top-14 -right-2 bg-navy text-white [animation-delay:0.15s]`}>P</span>
      <span aria-hidden className={`${pin} bottom-4 -left-1 bg-card text-link [animation-delay:0.3s]`}>P</span>
    </div>
  );
}

function SaveArt() {
  return (
    <div aria-hidden className="relative w-72 pt-14 text-left">
      <Parky mood="happy" className="absolute -top-2 right-3 h-24 w-26" />
      <div className="relative rounded-card bg-navy p-3.5 text-white shadow-overlay">
        <div className="grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-2xl bg-tile py-3 text-tile-ink">
            <p className="text-[0.65rem] font-bold tracking-[0.18em] text-text-secondary">FLOOR</p>
            <p className="text-4xl font-extrabold">B2</p>
          </div>
          <div className="rounded-2xl bg-primary py-3">
            <p className="text-[0.65rem] font-bold tracking-[0.18em]">BAY</p>
            <p className="text-4xl font-extrabold">128</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 px-1 text-sm font-semibold">
          <span className="flex items-center gap-1.5">
            <Camera className="size-4" /> Photo added
          </span>
          <span className="flex items-center gap-1.5">
            <MapPin className="size-4" /> Location saved
          </span>
        </div>
      </div>
    </div>
  );
}

function FindArt() {
  return (
    <div aria-hidden className={`${cardClass} w-72 overflow-hidden`}>
      <div className="relative h-44 overflow-hidden bg-blue-light">
        {/* Streets */}
        <span className="absolute top-[68%] h-4 w-full bg-card" />
        <span className="absolute left-[24%] h-full w-4 bg-card" />
        <span className="absolute left-[68%] h-full w-4 bg-card" />
        <span className="absolute top-[18%] h-3 w-full bg-card/70" />
        {/* The way back */}
        <span className="absolute top-[68%] left-[24%] mt-1.5 ml-1.5 w-[44%] border-t-4 border-dotted border-blue" />
        <span className="absolute top-[40%] left-[68%] ml-1.5 h-[calc(28%+10px)] border-l-4 border-dotted border-blue" />
        <span className="absolute top-[68%] left-[24%] -mt-0.5 size-5 rounded-full bg-primary ring-4 ring-white" />
        <span className="absolute top-[20%] left-[68%] -ml-4 grid size-12 place-items-center rounded-full bg-navy text-white shadow-raised ring-4 ring-white">
          <Car className="size-6" />
        </span>
        <Parky mood="guide" className="absolute bottom-0 -left-3 h-20 w-22" />
      </div>
      <div className="flex items-center justify-between gap-2 p-3.5">
        <span className="rounded-lg bg-navy px-2.5 py-1 text-base font-bold text-white">Bay 128</span>
        <span className="flex items-center gap-1.5 rounded-xl bg-blue-light px-3 py-2 text-sm font-semibold text-link">
          <Navigation className="size-4" /> Walk there
        </span>
      </div>
    </div>
  );
}

function Extras() {
  const { platform } = useInstall();
  const items = [
    { icon: CircleParking, text: "Find car parks near you or where you're going" },
    { icon: Bell, text: "Set a reminder to head back" },
    { icon: WifiOff, text: "Works with no signal, even in basements" },
    {
      icon: Lock,
      text: config.mode === "cloud" ? "Private to your account and backed up" : "Your records stay on this phone",
    },
  ];
  return (
    <div className="mt-6 w-full">
      <ul className="space-y-2.5 text-left">
        {items.map(({ icon: Icon, text }, i) => (
          <li key={text} className={`${cardClass} stagger flex items-center gap-3.5 p-3.5`} style={{ "--i": i } as React.CSSProperties}>
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-blue-light text-link">
              <Icon aria-hidden className="size-5.5" />
            </span>
            <span className="font-semibold">{text}</span>
          </li>
        ))}
      </ul>
      {platform !== "installed" && (
        <p className="mt-4 text-sm text-text-secondary">
          {platform === "ios" && config.mode === "local"
            ? "Tip: add ParkFinder to your Home Screen first, so Safari doesn't delete your saved spots."
            : "Tip: add ParkFinder to your Home Screen."}
        </p>
      )}
    </div>
  );
}

type Slide = { title: string; step?: string; art?: React.ReactNode; text?: React.ReactNode; list?: React.ReactNode };

const SLIDES: Slide[] = [
  {
    title: "Welcome to ParkFinder",
    text: "Never forget where you parked. I’m Parky, and here’s how it works.",
    art: <WelcomeArt />,
  },
  {
    step: "Step 1",
    title: "Save your spot",
    text: (
      <>
        When you park, tap <b>Save My Parking</b>. Take a photo and add the floor and bay number. Your location is
        saved too.
      </>
    ),
    art: <SaveArt />,
  },
  {
    step: "Step 2",
    title: "Find your car",
    text: (
      <>
        Tap <b>Find My Car</b> to see your photos, bay number and directions. Then tap <b>I found my car</b> and the
        spot moves to History.
      </>
    ),
    art: <FindArt />,
  },
  {
    title: "Good to know",
    list: <Extras />,
  },
];

export function Intro({ replay, onDone }: { replay: boolean; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const touchStart = useRef<number | null>(null);
  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;
  const go = (delta: number) => setIndex((i) => Math.min(SLIDES.length - 1, Math.max(0, i + delta)));

  return (
    <main
      aria-label="Introduction"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pt-[max(1rem,env(safe-area-inset-top))]"
      onTouchStart={(event) => (touchStart.current = event.touches[0].clientX)}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (start === null) return;
        const moved = event.changedTouches[0].clientX - start;
        if (Math.abs(moved) > 60) go(moved < 0 ? 1 : -1);
      }}
    >
      <div className="flex min-h-11 items-center justify-between">
        {index > 0 ? (
          <button type="button" onClick={() => go(-1)} aria-label="Previous" className={iconButtonClass}>
            <ChevronLeft aria-hidden className="size-6" />
          </button>
        ) : (
          <Logo />
        )}
        {!last && (
          <button
            type="button"
            onClick={onDone}
            className="min-h-11 rounded-xl px-3 font-semibold text-text-secondary transition-colors hover:text-link"
          >
            {replay ? "Close" : "Skip"}
          </button>
        )}
      </div>

      <div aria-live="polite" className="flex flex-1 flex-col justify-center py-4">
        <div key={index} className="flex animate-rise flex-col items-center text-center">
          {slide.art && (
            // Shrinks on short screens so the text and button still fit.
            <div className="mb-6 grid min-h-72 w-full place-items-center [@media(max-height:720px)]:mb-3 [@media(max-height:720px)]:min-h-0 [@media(max-height:720px)]:[zoom:0.7]">
              {slide.art}
            </div>
          )}
          {!slide.art && <Parky mood="excited" className="mb-2 h-32 w-36 [@media(max-height:720px)]:h-20" />}
          {slide.step && <p className="text-sm font-bold tracking-wide text-link uppercase">{slide.step}</p>}
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-heading">{slide.title}</h1>
          {slide.text && (
            <p className="mt-3 max-w-xs text-lg leading-relaxed text-text-secondary [&_b]:text-text">{slide.text}</p>
          )}
          {slide.list}
        </div>
      </div>

      <div className="sticky bottom-0 -mx-6 bg-background px-6 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="sr-only">
          Page {index + 1} of {SLIDES.length}
        </p>
        <div aria-hidden className="mb-5 flex justify-center gap-2 [@media(max-height:720px)]:mb-3">
          {SLIDES.map((item, i) => (
            <span
              key={item.title}
              className={`h-2 rounded-full transition-all duration-300 ${i === index ? "w-6 bg-primary" : "w-2 bg-border"}`}
            />
          ))}
        </div>
        <Button variant="primary" size="lg" className="w-full" onClick={() => (last ? onDone() : go(1))}>
          {last ? (replay ? "Done" : "Get started") : "Next"}
        </Button>
      </div>
    </main>
  );
}
