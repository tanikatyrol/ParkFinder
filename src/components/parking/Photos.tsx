"use client";

import { Camera, ImageOff, Images, LoaderCircle, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePhotoBlob } from "@/hooks/usePhotoBlob";
import { MAX_PHOTOS_PER_SESSION } from "@/lib/config";
import { compressImage } from "@/lib/image";
import type { ParkingPhoto } from "@/lib/types";
import { useToast } from "../ui/Toast";

/** Shows an on-device image; the temporary URL is released with the element. */
export function BlobImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const attach = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image) return;
      const url = URL.createObjectURL(blob);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [blob],
  );
  return <img ref={attach} alt={alt} className={className} />;
}

export function StoredPhoto({
  sessionId,
  photo,
  alt,
  className = "",
}: {
  sessionId: string;
  photo: ParkingPhoto;
  alt: string;
  className?: string;
}) {
  const { blob, loading } = usePhotoBlob(sessionId, photo);
  if (blob) return <BlobImage blob={blob} alt={alt} className={`object-cover ${className}`} />;
  return (
    <div className={`grid place-items-center bg-navy-50 text-navy-300 ${className}`}>
      {loading ? (
        <LoaderCircle aria-label="Loading photo" className="size-6 animate-spin" />
      ) : (
        <ImageOff role="img" aria-label="Photo not available offline" className="size-6" />
      )}
    </div>
  );
}

export interface DraftPhoto {
  key: string;
  blob: Blob;
}

/** "Take photo" opens the camera; "From gallery" allows several at once. */
export function PhotoPicker({
  existing = [],
  sessionId,
  drafts,
  onAdd,
  onRemoveDraft,
  onRemoveExisting,
}: {
  existing?: ParkingPhoto[];
  sessionId?: string;
  drafts: DraftPhoto[];
  onAdd: (photos: DraftPhoto[]) => void;
  onRemoveDraft: (key: string) => void;
  onRemoveExisting?: (photoId: string) => void;
}) {
  const toast = useToast();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(0);
  const counter = useRef(0);
  const count = existing.length + drafts.length;
  const full = count >= MAX_PHOTOS_PER_SESSION;

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function handleFiles(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = ""; // allow choosing the same file again
    if (!files.length) return;
    const room = MAX_PHOTOS_PER_SESSION - count;
    if (files.length > room) toast(`You can attach up to ${MAX_PHOTOS_PER_SESSION} photos.`, "info");
    const selected = files.slice(0, room);
    setProcessing((n) => n + selected.length);
    for (const file of selected) {
      try {
        const blob = await compressImage(file);
        if (mounted.current) onAdd([{ key: `draft-${Date.now()}-${counter.current++}`, blob }]);
      } catch (error) {
        toast(error instanceof Error ? error.message : "Couldn't add that photo.", "error");
      } finally {
        setProcessing((n) => n - 1);
      }
    }
  }

  const tile = "relative aspect-square overflow-hidden rounded-2xl bg-navy-50";

  return (
    <div>
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="camera-input"
        onChange={(event) => void handleFiles(event.currentTarget)}
      />
      <input
        ref={gallery}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="gallery-input"
        onChange={(event) => void handleFiles(event.currentTarget)}
      />
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={full}
          onClick={() => camera.current?.click()}
          className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl bg-navy-900 font-semibold text-white transition active:scale-[0.98] disabled:opacity-40"
        >
          <Camera aria-hidden className="size-7" />
          Take photo
        </button>
        <button
          type="button"
          disabled={full}
          onClick={() => gallery.current?.click()}
          className="flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl bg-accent-50 font-semibold text-accent-600 transition active:scale-[0.98] disabled:opacity-40"
        >
          <Images aria-hidden className="size-7" />
          From gallery
        </button>
      </div>

      {(count > 0 || processing > 0) && (
        <ul className="mt-3 grid grid-cols-3 gap-2.5" aria-label="Photos">
          {sessionId &&
            existing.map((photo, index) => (
              <li key={photo.id} className={tile}>
                <StoredPhoto sessionId={sessionId} photo={photo} alt={`Parking photo ${index + 1}`} className="size-full" />
                {onRemoveExisting && <RemoveButton onClick={() => onRemoveExisting(photo.id)} />}
              </li>
            ))}
          {drafts.map((draft, index) => (
            <li key={draft.key} className={tile}>
              <BlobImage blob={draft.blob} alt={`New photo ${index + 1}`} className="size-full object-cover" />
              <RemoveButton onClick={() => onRemoveDraft(draft.key)} />
            </li>
          ))}
          {processing > 0 && (
            <li className={`${tile} grid place-items-center`}>
              <LoaderCircle aria-label="Processing photo" className="size-6 animate-spin text-accent" />
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Remove photo"
      className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-navy-900/80 text-white backdrop-blur"
    >
      <X aria-hidden className="size-4.5" />
    </button>
  );
}
