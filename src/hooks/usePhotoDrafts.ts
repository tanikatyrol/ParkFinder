"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { MAX_PHOTOS_PER_SESSION } from "@/lib/config";
import { compressImage } from "@/lib/image";

export interface DraftPhoto {
  key: string;
  blob: Blob;
}

/**
 * Photos chosen but not yet saved. Shrinking a phone photo takes a moment, so
 * photos still being processed count towards the limit and a save waits for them.
 *
 * @param kept photos already on the record that are staying
 */
export function usePhotoDrafts(kept: number) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<DraftPhoto[]>([]);
  const [processing, setProcessing] = useState(0);
  // Refs are up to date immediately, unlike state read from an earlier render.
  const list = useRef<DraftPhoto[]>([]);
  const inFlight = useRef(0);
  const waiting = useRef<(() => void)[]>([]);
  const counter = useRef(0);

  const replace = (next: DraftPhoto[]) => {
    list.current = next;
    setDrafts(next);
  };

  const countInFlight = (change: number) => {
    inFlight.current += change;
    setProcessing(inFlight.current);
    if (!inFlight.current) for (const done of waiting.current.splice(0)) done();
  };

  async function add(files: File[]) {
    const room = Math.max(0, MAX_PHOTOS_PER_SESSION - kept - list.current.length - inFlight.current);
    if (files.length > room) toast(`You can attach up to ${MAX_PHOTOS_PER_SESSION} photos.`, "info");
    const selected = files.slice(0, room);
    if (!selected.length) return;
    countInFlight(selected.length);
    for (const file of selected) {
      try {
        const blob = await compressImage(file);
        replace([...list.current, { key: `draft-${Date.now()}-${counter.current++}`, blob }]);
      } catch (error) {
        toast(error instanceof Error ? error.message : "Couldn't add that photo.", "error");
      } finally {
        countInFlight(-1);
      }
    }
  }

  const remove = (key: string) => replace(list.current.filter((d) => d.key !== key));

  /** Every chosen photo, once none are still being processed. */
  const whenReady = () =>
    new Promise<Blob[]>((resolve) => {
      const done = () => resolve(list.current.map((d) => d.blob));
      if (inFlight.current) waiting.current.push(done);
      else done();
    });

  return { drafts, processing, add, remove, whenReady };
}
