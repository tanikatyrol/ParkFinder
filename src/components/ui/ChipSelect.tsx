"use client";

import { useId, useState } from "react";

export const chipClass = (selected: boolean) =>
  `min-h-11 min-w-11 rounded-xl px-4 text-[0.95rem] font-semibold transition duration-150 active:scale-95 ${
    selected
      ? "bg-selected text-white shadow-raised"
      : "bg-card text-text ring-1 ring-border hover:text-link hover:ring-blue/50"
  }`;

export const inputClass =
  "w-full rounded-xl bg-card px-4 ring-1 ring-field transition-shadow hover:ring-blue/50 focus:ring-blue";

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
      <legend className="mb-2 text-sm font-semibold text-text-secondary">{label}</legend>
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
            className={`${inputClass} mt-2 min-h-12 font-semibold placeholder:font-normal`}
          />
        </>
      )}
    </fieldset>
  );
}
