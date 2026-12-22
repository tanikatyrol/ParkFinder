"use client";

import { useId, useState } from "react";

export const chipClass = (selected: boolean) =>
  `min-h-11 min-w-11 rounded-xl px-4 text-[0.95rem] font-semibold transition active:scale-95 ${
    selected ? "bg-navy-900 text-white shadow-card" : "bg-canvas text-ink ring-1 ring-line hover:bg-navy-50"
  }`;

/** Tap-friendly single choice with an "Other" option for anything else. */
export function ChipSelect({
  label,
  options,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  maxLength: number;
}) {
  const [custom, setCustom] = useState(() => value !== "" && !options.includes(value));
  const inputId = useId();

  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={!custom && value === option}
            onClick={() => {
              setCustom(false);
              onChange(!custom && value === option ? "" : option);
            }}
            className={chipClass(!custom && value === option)}
          >
            {option}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={custom}
          onClick={() => {
            setCustom(!custom);
            onChange("");
          }}
          className={chipClass(custom)}
        >
          Other
        </button>
      </div>
      {custom && (
        <>
          <label htmlFor={inputId} className="sr-only">
            Other {label}
          </label>
          <input
            id={inputId}
            autoFocus
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            maxLength={maxLength}
            autoComplete="off"
            className="mt-2 min-h-12 w-full rounded-xl bg-canvas px-4 font-semibold ring-1 ring-line placeholder:font-normal placeholder:text-muted"
          />
        </>
      )}
    </fieldset>
  );
}
