"use client";

import { useEffect, useState } from "react";
import { useParking } from "@/components/providers/ParkingProvider";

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
      .then((blob) => active && setResult({ id, blob }))
      .catch(() => active && setResult({ id, blob: null }));
    return () => {
      active = false;
    };
  }, [sessionId, id, storagePath, loadPhoto]);

  const current = result && result.id === id ? result : null;
  return { blob: current?.blob ?? null, loading: Boolean(id) && !current };
}
