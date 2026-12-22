"use client";

import { Camera, ImageOff, Images, LoaderCircle, X } from "lucide-react";
import { useCallback, useRef } from "react";
import { usePhotoBlob } from "@/hooks/usePhotoBlob";
import type { DraftPhoto } from "@/hooks/usePhotoDrafts";
import { MAX_PHOTOS_PER_SESSION } from "@/lib/config";
import type { ParkingPhoto } from "@/lib/types";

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
  // Lazy and async: long lists only decode what's on screen, off the main thread.
  return <img ref={attach} alt={alt} className={className} loading="lazy" decoding="async" />;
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
    <div className={`grid place-items-center bg-elevated text-text-muted ${className}`}>
      {loading ? (
        <LoaderCircle aria-label="Loading photo" className="size-6 animate-spin" />
      ) : (
        <ImageOff role="img" aria-label="Photo not available offline" className="size-6" />
      )}
    </div>
  );
}

/** "Take photo" opens the camera; "From gallery" allows several at once. */
export function PhotoPicker({
  existing = [],
  sessionId,
  drafts,
  processing,
  onAdd,
  onRemoveDraft,
  onRemoveExisting,
}: {
  existing?: ParkingPhoto[];
  sessionId?: string;
  drafts: DraftPhoto[];
  /** How many chosen photos are still being shrunk. */
  processing: number;
  onAdd: (files: File[]) => void;
  onRemoveDraft: (key: string) => void;
  onRemoveExisting?: (photoId: string) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const count = existing.length + drafts.length;
  const full = count + processing >= MAX_PHOTOS_PER_SESSION;

  function handleFiles(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = ""; // allow choosing the same file again
    if (files.length) onAdd(files);
  }

  const pickClass =
    "flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-elevated font-semibold ring-1 transition not-disabled:active:scale-[0.98] disabled:text-text-muted disabled:ring-border-subtle [&_svg]:text-primary disabled:[&_svg]:text-text-muted";
  const tile = "relative aspect-square overflow-hidden rounded-2xl bg-elevated";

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
        onChange={(event) => handleFiles(event.currentTarget)}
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
        onChange={(event) => handleFiles(event.currentTarget)}
      />
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={full}
          onClick={() => camera.current?.click()}
          className={`${pickClass} ring-primary/60 not-disabled:hover:ring-primary`}
        >
          <Camera aria-hidden className="size-6" />
          Take photo
        </button>
        <button
          type="button"
          disabled={full}
          onClick={() => gallery.current?.click()}
          className={`${pickClass} ring-border not-disabled:hover:ring-primary/60`}
        >
          <Images aria-hidden className="size-6" />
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
              <LoaderCircle aria-label="Processing photo" className="size-6 animate-spin text-primary" />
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
      className="absolute top-0 right-0 grid size-11 place-items-center"
    >
      <span className="grid size-8 place-items-center rounded-full bg-black/75 text-white backdrop-blur">
        <X aria-hidden className="size-4.5" />
      </span>
    </button>
  );
}
