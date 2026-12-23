"use client";

import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useEffect, useRef, useState, ViewTransition } from "react";
import type { ParkingPhoto } from "@/lib/types";
import { StoredPhoto } from "./Photos";

/** Swipeable photo strip with a full-screen viewer for reading signs. */
export function PhotoGallery({ sessionId, photos }: { sessionId: string; photos: ParkingPhoto[] }) {
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const shown = Math.min(index, photos.length - 1);

  const onScroll = () => {
    const element = strip.current;
    if (element) setIndex(Math.round(element.scrollLeft / element.clientWidth));
  };

  return (
    <div className="relative">
      <ViewTransition name={`photo-${sessionId}`} share="morph" default="none">
        <div
          ref={strip}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto rounded-card border border-border shadow-card scrollbar-none"
        >
          {photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setViewer(i)}
              aria-label={`Open photo ${i + 1} of ${photos.length} full screen`}
              className="aspect-4/3 w-full shrink-0 snap-center"
            >
              <StoredPhoto sessionId={sessionId} photo={photo} alt={`Parking photo ${i + 1}`} className="size-full" />
            </button>
          ))}
        </div>
      </ViewTransition>
      <span className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-navy/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
        <Expand aria-hidden className="size-3.5" />
        {photos.length > 1 ? `${shown + 1} / ${photos.length}` : "Tap to zoom"}
      </span>
      {photos.length > 1 && (
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {photos.map((photo, i) => (
            <span key={photo.id} className={`h-1.5 rounded-full shadow transition-all duration-300 ${i === shown ? "w-5 bg-white" : "w-1.5 bg-white/60"}`} />
          ))}
        </span>
      )}
      {viewer !== null && <Viewer sessionId={sessionId} photos={photos} start={viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}

function Viewer({
  sessionId,
  photos,
  start,
  onClose,
}: {
  sessionId: string;
  photos: ParkingPhoto[];
  start: number;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(start);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const step = (delta: number) => setIndex((i) => (i + delta + photos.length) % photos.length);
  const control =
    "grid place-items-center rounded-full bg-white/15 transition hover:bg-white hover:text-navy active:scale-90";

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
      }}
      aria-label="Photo viewer"
      className="m-0 h-dvh max-h-none w-screen max-w-none animate-fade bg-black text-white backdrop:bg-black"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
          <span className="text-sm font-semibold">
            {index + 1} of {photos.length}
          </span>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close photo" className={`${control} size-11`}>
            <X aria-hidden className="size-6" />
          </button>
        </div>
        {/* Pinch to zoom works on the image itself. */}
        <div className="min-h-0 flex-1 overflow-auto">
          <StoredPhoto
            key={photos[index].id}
            sessionId={sessionId}
            photo={photos[index]}
            alt={`Parking photo ${index + 1}`}
            className="h-full w-full animate-fade bg-black object-contain!"
          />
        </div>
        {photos.length > 1 && (
          <div className="flex justify-center gap-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className={`${control} size-12`}>
              <ChevronLeft aria-hidden className="size-6" />
            </button>
            <button type="button" onClick={() => step(1)} aria-label="Next photo" className={`${control} size-12`}>
              <ChevronRight aria-hidden className="size-6" />
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
