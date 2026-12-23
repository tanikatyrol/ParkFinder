"use client";

import { useEffect, useState } from "react";
import { useParking } from "@/components/providers/ParkingProvider";

// Photos already read this visit show at once when a screen is reopened, with no
// spinner in between. Photo ids are never reused, so these can't go out of date.
const recent = new Map<string, Blob>();
const KEPT = 40;

function keep(id: string, blob: Blob) {
  recent.delete(id);
  recent.set(id, blob);
  if (recent.size > KEPT) recent.delete(recent.keys().next().value!);
}

/** Loads a saved photo from the device (or downloads it from Supabase once). */
export function usePhotoBlob(sessionId: string, photo: { id: string; storagePath: string | null } | undefined) {
  const { loadPhoto } = useParking();
  const [result, setResult] = useState<{ id: string; blob: Blob | null } | null>(null);
  const id = photo?.id;
  const storagePath = photo?.storagePath ?? null;

  useEffect(() => {
    if (!id) return;
    let active = true;
    loadPhoto(sessionId, { id, storagePath })
      .then((loaded) => {
        // Stick with a copy that's already on screen, so the image doesn't reload.
        const blob = loaded && (recent.get(id) ?? loaded);
        if (blob) keep(id, blob);
        if (active) setResult({ id, blob });
      })
      .catch(() => active && setResult({ id, blob: null }));
    return () => {
      active = false;
    };
  }, [sessionId, id, storagePath, loadPhoto]);

  const current = result && result.id === id ? result : null;
  const blob = current ? current.blob : ((id && recent.get(id)) ?? null);
  return { blob: blob || null, loading: Boolean(id) && !current && !blob };
}
