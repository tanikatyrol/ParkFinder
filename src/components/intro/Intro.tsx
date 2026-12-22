"use client";

import { Bell, Camera, Car, ChevronLeft, CircleParking, Lock, MapPin, Navigation, WifiOff } from "lucide-react";
import { useRef, useState } from "react";
import { config } from "@/lib/config";
import { useInstall } from "@/lib/install";
import { LogoMark } from "../brand/Logo";
import { Button } from "../ui/Button";

function WelcomeArt() {
  return (
    <div aria-hidden className="grid size-56 place-items-center rounded-full bg-accent-50">
      <div className="grid size-40 place-items-center rounded-full bg-accent-100">
        <LogoMark className="size-24 drop-shadow-xl" />
      </div>
    </div>
  );
}

function SaveArt() {
  return (
    <div aria-hidden className="w-64 rounded-4xl bg-white p-4 text-left shadow-card">
      <div className="grid h-28 place-items-center rounded-3xl bg-navy-900 text-white">
        <Camera className="size-11" />
      </div>
      <div className="mt-3 flex gap-2 text-base font-bold text-white">
        <span className="rounded-lg bg-navy-900 px-2.5 py-1">B2</span>
        <span className="rounded-lg bg-accent px-2.5 py-1">Bay 128</span>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
        <MapPin className="size-4" /> Location saved
      </p>
    </div>
  );
}

function FindArt() {
  return (
    <div aria-hidden className="w-64 overflow-hidden rounded-4xl bg-white shadow-card">
      <div className="relative h-40 overflow-hidden bg-navy-100">
        <span className="absolute top-[68%] h-3.5 w-full bg-white" />
        <span className="absolute left-[24%] h-full w-3.5 bg-white" />
        <span className="absolute top-[28%] left-[68%] h-full w-3.5 bg-white" />
        <span className="absolute top-[68%] left-[24%] mt-[5px] ml-1.5 w-[44%] border-t-4 border-dotted border-accent" />
        <span className="absolute top-[48%] left-[68%] ml-[5px] h-[calc(20%+9px)] border-l-4 border-dotted border-accent" />
        <span className="absolute top-[68%] left-[24%] -mt-0.5 size-4.5 rounded-full bg-accent ring-4 ring-white" />
        <span className="absolute top-[18%] left-[68%] -ml-4 grid size-12 place-items-center rounded-full bg-navy-900 text-white ring-4 ring-white">
          <Car className="size-6" />
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 p-4">
        <span className="rounded-lg bg-accent px-2.5 py-1 text-base font-bold text-white">Bay 128</span>
        <span className="flex items-center gap-1.5 rounded-xl bg-navy-900 px-3 py-2 text-sm font-semibold text-white">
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
        {items.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-3.5 rounded-3xl bg-white p-3.5 shadow-card">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-50 text-accent">
              <Icon aria-hidden className="size-5.5" />
            </span>
            <span className="font-semibold">{text}</span>
          </li>
        ))}
      </ul>
      {platform !== "installed" && (
        <p className="mt-4 text-sm text-muted">Tip: add ParkFinder to your Home Screen.</p>
      )}
    </div>
  );
}

type Slide = { title: string; step?: string; art?: React.ReactNode; text?: React.ReactNode; list?: React.ReactNode };

const SLIDES: Slide[] = [
  {
    title: "Welcome to ParkFinder",
    text: "Never forget where you parked. Here’s how it works.",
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
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous"
            className="grid size-11 place-items-center rounded-full bg-white shadow-card"
          >
            <ChevronLeft aria-hidden className="size-6" />
          </button>
        ) : (
          <span />
        )}
        {!last && (
          <button type="button" onClick={onDone} className="min-h-11 rounded-xl px-3 font-semibold text-muted">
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
          {slide.step && <p className="text-sm font-bold tracking-wide text-accent uppercase">{slide.step}</p>}
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-navy-900">{slide.title}</h1>
          {slide.text && <p className="mt-3 max-w-xs text-lg leading-relaxed text-muted [&_b]:text-ink">{slide.text}</p>}
          {slide.list}
        </div>
      </div>

      <div className="sticky bottom-0 -mx-6 bg-canvas px-6 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="sr-only">
          Page {index + 1} of {SLIDES.length}
        </p>
        <div aria-hidden className="mb-5 flex justify-center gap-2 [@media(max-height:720px)]:mb-3">
          {SLIDES.map((item, i) => (
            <span
              key={item.title}
              className={`h-2 rounded-full transition-all ${i === index ? "w-6 bg-accent" : "w-2 bg-navy-100"}`}
            />
          ))}
        </div>
        <Button variant="accent" size="lg" className="w-full" onClick={() => (last ? onDone() : go(1))}>
          {last ? (replay ? "Done" : "Get started") : "Next"}
        </Button>
      </div>
    </main>
  );
}
