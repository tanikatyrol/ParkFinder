"use client";

import { useId, useState } from "react";
import type { VehicleDetails } from "@/lib/data/store";
import { LIMITS } from "@/lib/config";
import { Button } from "../ui/Button";
import { inputClass } from "../ui/ChipSelect";

/** A vehicle's name and number plate. */
export function VehicleForm({
  initial = { name: "", plate: "" },
  submitLabel,
  onSubmit,
}: {
  initial?: VehicleDetails;
  submitLabel: string;
  onSubmit: (details: VehicleDetails) => Promise<void>;
}) {
  const ids = { name: useId(), plate: useId(), error: useId() };
  const [name, setName] = useState(initial.name);
  const [plate, setPlate] = useState(initial.plate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) return setError("Give it a name, for example “Motorbike”.");
    setBusy(true);
    setError("");
    try {
      await onSubmit({ name: name.trim(), plate: plate.trim().toUpperCase() });
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const label = "mb-2 block text-sm font-semibold text-text-secondary";
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor={ids.name} className={label}>
          Name
        </label>
        <input
          id={ids.name}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Family car or Motorbike"
          maxLength={LIMITS.vehicleName}
          autoComplete="off"
          enterKeyHint="done"
          aria-describedby={error ? ids.error : undefined}
          className={`${inputClass} min-h-12 font-semibold placeholder:font-normal`}
        />
      </div>
      <div>
        <label htmlFor={ids.plate} className={label}>
          Number plate <span className="font-normal">(optional)</span>
        </label>
        <input
          id={ids.plate}
          value={plate}
          onChange={(event) => setPlate(event.target.value)}
          placeholder="e.g. VAB 1234"
          maxLength={LIMITS.plate}
          autoCapitalize="characters"
          autoComplete="off"
          enterKeyHint="done"
          className={`${inputClass} min-h-12 font-semibold uppercase placeholder:font-normal placeholder:normal-case`}
        />
      </div>
      {error && (
        <p id={ids.error} role="alert" className="text-sm font-semibold text-error-ink">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" className="w-full" loading={busy}>
        {submitLabel}
      </Button>
    </form>
  );
}
