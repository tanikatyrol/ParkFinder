"use client";

import { Camera, ImageOff, Images, X } from "lucide-react";
import { useCallback, useRef } from "react";
import { usePhotoBlob } from "@/hooks/usePhotoBlob";
import type { DraftPhoto } from "@/hooks/usePhotoDrafts";
import { MAX_PHOTOS_PER_SESSION } from "@/lib/config";
import type { ParkingPhoto } from "@/lib/types";
import { SmallSpinner } from "../ui/States";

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
    <div className={`grid place-items-center bg-blue-light text-secondary ${className}`}>
      {loading ? (
        <SmallSpinner className="size-6" label="Loading photo" />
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
  canRemove = () => true,
}: {
  existing?: ParkingPhoto[];
  sessionId?: string;
  drafts: DraftPhoto[];
  /** How many chosen photos are still being shrunk. */
  processing: number;
  onAdd: (files: File[]) => void;
  onRemoveDraft: (key: string) => void;
  onRemoveExisting?: (photoId: string) => void;
  /** Family members can't remove each other's photos. */
  canRemove?: (photo: ParkingPhoto) => boolean;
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
    "flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed font-semibold transition not-disabled:active:scale-[0.98] disabled:border-border disabled:text-text-secondary";
  const tile = "relative aspect-square animate-pop overflow-hidden rounded-2xl bg-blue-light";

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
          className={`${pickClass} border-blue/50 bg-blue-light text-link-hover not-disabled:hover:border-blue`}
        >
          <Camera aria-hidden className="size-7" />
          Take photo
        </button>
        <button
          type="button"
          disabled={full}
          onClick={() => gallery.current?.click()}
          className={`${pickClass} border-field/60 bg-card not-disabled:hover:border-blue/60 not-disabled:hover:text-link`}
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
                {onRemoveExisting && canRemove(photo) && <RemoveButton onClick={() => onRemoveExisting(photo.id)} />}
              </li>
            ))}
          {drafts.map((draft, index) => (
            <li key={draft.key} className={tile}>
              <BlobImage blob={draft.blob} alt={`New photo ${index + 1}`} className="size-full object-cover" />
              <RemoveButton onClick={() => onRemoveDraft(draft.key)} />
            </li>
          ))}
          {processing > 0 && (
            <li className={`${tile} shimmer grid place-items-center`}>
              <SmallSpinner className="size-6" label="Processing photo" />
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Remove photo" className="absolute top-0 right-0 grid size-11 place-items-center">
      <span className="grid size-8 place-items-center rounded-full bg-navy/80 text-white backdrop-blur">
        <X aria-hidden className="size-4.5" />
      </span>
    </button>
  );
}
