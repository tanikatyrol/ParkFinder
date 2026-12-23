"use client";

import { Car, ChevronRight, Link2, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { sessionTitle } from "@/lib/format";
import { inviteCode, keepInvite } from "@/lib/invite";
import { personName, vehicleChoices, vehicleKey, type VehicleChoice } from "@/lib/vehicles";
import { Screen, TopBar } from "../layout/Screen";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { Card, cardClass, CardTitle } from "../ui/Card";
import { inputClass } from "../ui/ChipSelect";
import { Sheet } from "../ui/Sheet";
import { CardSkeleton, ErrorState } from "../ui/States";
import { useToast } from "../ui/Toast";
import { VehicleForm } from "../vehicles/VehicleForm";

export const vehicleHref = (choice: VehicleChoice) => `/vehicle?id=${choice.id ?? "mine"}`;

/** Who else sees it, in a few words. */
export function sharingSummary(choice: VehicleChoice): string {
  const vehicle = choice.record;
  if (!choice.mine) return `Shared by ${personName(vehicle?.ownerLabel)}`;
  const count = vehicle?.members.length ?? 0;
  return count ? `Shared with ${count} ${count === 1 ? "person" : "people"}` : "Only you";
}

/** Pasting the link does the same as tapping it, for the Home Screen app on iPhone. */
function JoinCard() {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState(false);

  return (
    <Card>
      <CardTitle icon={Link2}>Join a family member&apos;s car</CardTitle>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const code = inviteCode(text);
          if (!code) return setError(true);
          keepInvite(code);
          router.push("/join");
        }}
      >
        <label htmlFor={id} className="mb-2 block text-sm text-text-secondary">
          Paste the invite link they sent you.
        </label>
        <div className="flex gap-2">
          <input
            id={id}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError(false);
            }}
            placeholder="https://…"
            inputMode="url"
            autoComplete="off"
            className={`${inputClass} min-h-12 min-w-0 flex-1`}
          />
          <Button type="submit" variant="soft">
            Open
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-error-ink">
            That isn&apos;t a ParkFinder invite link.
          </p>
        )}
      </form>
    </Card>
  );
}

export function VehiclesView() {
  const { ready, me, vehicles, parked, sharing, saveVehicle, loadError, retry } = useParking();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const choices = vehicleChoices(vehicles, me);

  return (
    <Screen header={<TopBar title="Vehicles" backHref="/settings" />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <CardSkeleton />
      ) : (
        <div className="space-y-4 pt-2">
          <ul className="space-y-3">
            {choices.map((choice) => {
              const spot = parked.find((s) => vehicleKey(s, vehicles, me) === choice.id);
              return (
                <li key={choice.id ?? "mine"}>
                  <Link
                    href={vehicleHref(choice)}
                    className={`${cardClass} group flex items-center gap-3.5 p-3.5 transition duration-200 hover:border-blue/40 hover:shadow-raised active:scale-[0.99]`}
                  >
                    <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl bg-blue-light text-link">
                      <Car className="size-7" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{choice.name}</span>
                      <span className="block truncate text-sm text-text-secondary">
                        {[choice.plate, sharingSummary(choice)].filter(Boolean).join(" · ")}
                      </span>
                      {spot && (
                        <span className="block truncate text-sm font-bold text-success-ink">
                          Parked at {sessionTitle(spot)}
                        </span>
                      )}
                    </span>
                    <ChevronRight aria-hidden className="size-5 shrink-0 text-secondary transition group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}
          </ul>

          <Button variant="secondary" size="lg" className="w-full" onClick={() => setAdding(true)}>
            <Plus aria-hidden className="size-6" />
            Add a vehicle
          </Button>

          {sharing && <JoinCard />}
        </div>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a vehicle">
        <VehicleForm
          submitLabel="Add vehicle"
          onSubmit={async (details) => {
            await saveVehicle(undefined, details);
            setAdding(false);
            toast(`${details.name} added`);
          }}
        />
      </Sheet>
    </Screen>
  );
}
