import type { VehicleChoice } from "@/lib/vehicles";
import { chipClass } from "../ui/ChipSelect";

/** Tap one vehicle. `value` is its id (null: the implied "My car"), or undefined for "All". */
export function VehicleChips({
  label,
  choices,
  value,
  onChange,
  all,
  hideLabel = false,
}: {
  label: string;
  choices: VehicleChoice[];
  value: string | null | undefined;
  onChange: (value: string | null | undefined) => void;
  /** Text for a first chip that picks none of them in particular. */
  all?: string;
  hideLabel?: boolean;
}) {
  const options = [
    ...(all ? [{ key: "all", id: undefined, name: all }] : []),
    ...choices.map((c) => ({ key: c.id ?? "mine", id: c.id, name: c.name })),
  ];
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-2 text-sm font-semibold text-text-secondary"}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
            className={`${chipClass(value === option.id)} max-w-full truncate`}
          >
            {option.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
