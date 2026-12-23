"use client";

import { Car, ChevronRight, Copy, Link2, Pencil, Plus, Share2, Trash2, UserMinus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { formatDate, sessionTitle } from "@/lib/format";
import { personName, vehicleChoices, vehicleKey, type VehicleChoice } from "@/lib/vehicles";
import { Screen, TopBar } from "../layout/Screen";
import { useParking, type Sharing } from "../providers/ParkingProvider";
import { Button, buttonClass, iconButtonClass } from "../ui/Button";
import { Card, cardClass, CardTitle } from "../ui/Card";
import { inputClass } from "../ui/ChipSelect";
import { ConfirmSheet, Sheet } from "../ui/Sheet";
import { CardSkeleton, EmptyState, ErrorState } from "../ui/States";
import { useToast } from "../ui/Toast";
import { VehicleForm } from "../vehicles/VehicleForm";
import { sharingSummary } from "./VehiclesView";

/** Your vehicle: invite family, and see or remove who has access. */
function ShareCard({ choice, sharing }: { choice: VehicleChoice; sharing: Sharing }) {
  const router = useRouter();
  const toast = useToast();
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ userId: string; label: string } | null>(null);
  const members = choice.record?.members ?? [];

  async function run(what: string, task: () => Promise<void>) {
    setBusy(what);
    try {
      await task();
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  // Sharing needs a second tap: phones only open the share sheet straight from one.
  const send = async () => {
    try {
      await navigator.share({ title: "Share a car on ParkFinder", text: `Join “${choice.name}” on ParkFinder`, url: link });
    } catch (error) {
      if ((error as DOMException).name !== "AbortError") await copy();
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast("Invite link copied");
    } catch {
      toast("Press and hold the link to copy it.", "info");
    }
  };

  return (
    <Card>
      <CardTitle icon={Users}>Share with family</CardTitle>
      <p className="text-sm text-text-secondary">
        They can see where it&apos;s parked, its past spots and photos, and save new ones. Each person needs their own
        ParkFinder account.
      </p>

      {members.length > 0 && (
        <ul aria-label="Shared with" className="mt-3 divide-y divide-border">
          {members.map((member) => (
            <li key={member.userId} className="flex items-center gap-3 py-2">
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-light font-bold text-link uppercase">
                {(member.label || "?").slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold wrap-anywhere">{member.label || "Family member"}</span>
                <span className="block text-xs text-text-secondary">Joined {formatDate(member.joinedAt)}</span>
              </span>
              <button
                type="button"
                onClick={() => setRemoving(member)}
                aria-label={`Remove ${member.label}`}
                className={iconButtonClass}
              >
                <UserMinus aria-hidden className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {link ? (
        <div className="mt-3 animate-rise space-y-2">
          <input
            readOnly
            value={link}
            aria-label="Invite link"
            onFocus={(event) => event.target.select()}
            className={`${inputClass} min-h-12 text-sm`}
          />
          <div className={`grid gap-2 ${typeof navigator.share === "function" ? "grid-cols-2" : ""}`}>
            {typeof navigator.share === "function" && (
              <Button variant="primary" onClick={() => void send()}>
                <Share2 aria-hidden className="size-5" />
                Send
              </Button>
            )}
            <Button variant="soft" onClick={() => void copy()}>
              <Copy aria-hidden className="size-5" />
              Copy link
            </Button>
          </div>
          <p className="text-xs text-text-secondary">
            Anyone with this link can join for the next 7 days, so only send it to people you trust.
          </p>
        </div>
      ) : (
        <Button
          variant="primary"
          className="mt-3 w-full"
          loading={busy === "invite"}
          disabled={busy !== null}
          onClick={() =>
            void run("invite", async () => {
              const invite = await sharing.invite(choice.id);
              setLink(invite.link);
              // Sharing the first car gives it a record, and so an id.
              if (invite.vehicleId !== choice.id) router.replace(`/vehicle?id=${invite.vehicleId}`, { scroll: false });
            })
          }
        >
          {busy !== "invite" && <Link2 aria-hidden className="size-5" />}
          Make an invite link
        </Button>
      )}

      {choice.record && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 w-full"
          loading={busy === "revoke"}
          disabled={busy !== null}
          onClick={() =>
            void run("revoke", async () => {
              await sharing.revoke(choice.record!.id);
              setLink("");
              toast("Invite links turned off");
            })
          }
        >
          Turn off invite links
        </Button>
      )}

      <ConfirmSheet
        open={removing !== null}
        title={`Remove ${removing?.label || "this person"}?`}
        message="They'll no longer see this car or its spots, and any invite links stop working. Spots they saved stay in its history."
        confirmLabel="Remove"
        busy={busy === "remove"}
        onClose={() => setRemoving(null)}
        onConfirm={() =>
          void run("remove", async () => {
            await sharing.removeMember(choice.record!.id, removing!.userId);
            setLink("");
            setRemoving(null);
            toast("Removed");
          })
        }
      />
    </Card>
  );
}

export function VehicleView() {
  const id = useSearchParams().get("id");
  const { ready, me, vehicles, parked, sharing, saveVehicle, deleteVehicle, syncNow, loadError, retry } = useParking();
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "leave" | null>(null);
  const [busy, setBusy] = useState(false);
  const choices = vehicleChoices(vehicles, me);
  // "mine" is the first vehicle, which has no record until it's renamed or shared.
  const choice = choices.find((c) => (id === "mine" ? c.mine : c.id === id));
  const record = choice?.record;
  const spot = choice && parked.find((s) => vehicleKey(s, vehicles, me) === choice.id);

  // Fetch the latest: someone may have joined since the last check.
  useEffect(() => {
    void syncNow();
  }, [syncNow]);

  async function removeAndClose(task: () => Promise<void>, done: string) {
    setBusy(true);
    try {
      await task();
      router.replace("/vehicles");
      toast(done);
    } catch (error) {
      toast((error as Error).message, "error");
      setBusy(false);
      setConfirm(null);
    }
  }

  // With only one vehicle of your own that isn't shared, there's nothing deleting it would change.
  const deletable = choice?.mine && record && (choices.filter((c) => c.mine).length > 1 || record.members.length > 0);
  const others = record?.members.filter((m) => m.userId !== me) ?? [];

  return (
    <Screen header={<TopBar title="Vehicle" backHref="/vehicles" />}>
      {loadError ? (
        <ErrorState message={loadError} onRetry={retry} />
      ) : !ready ? (
        <CardSkeleton />
      ) : !choice ? (
        <EmptyState
          mood="confused"
          title="Vehicle not found"
          action={
            <Link href="/vehicles" className={buttonClass("primary", "md", "w-full")}>
              Back to vehicles
            </Link>
          }
        >
          It may have been deleted, or is no longer shared with you.
        </EmptyState>
      ) : (
        <div className="space-y-4 pt-2">
          <section aria-label={choice.name} className="rounded-card bg-navy p-4 text-white shadow-overlay">
            <div className="flex items-center gap-3.5">
              <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/12">
                <Car className="size-7" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-2xl leading-tight font-extrabold wrap-break-word">{choice.name}</h2>
                <p className="text-sm text-navy-muted">
                  {[choice.plate, sharingSummary(choice)].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            {choice.mine && (
              <Button variant="secondary" size="sm" className="mt-4 w-full" onClick={() => setEditing(true)}>
                <Pencil aria-hidden className="size-4.5" />
                Change name or number plate
              </Button>
            )}
          </section>

          {spot ? (
            <Link href={`/find?id=${spot.id}`} className={`${cardClass} flex items-center gap-3 p-4 hover:border-blue/40`}>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-success-ink">Parked now</span>
                <span className="block truncate font-semibold">{sessionTitle(spot)}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-secondary" />
            </Link>
          ) : (
            <Link href={`/save${choice.id ? `?vehicle=${choice.id}` : ""}`} className={buttonClass("soft", "md", "w-full")}>
              <Plus aria-hidden className="size-5" />
              Save where it&apos;s parked
            </Link>
          )}

          {sharing &&
            (choice.mine ? (
              <ShareCard choice={choice} sharing={sharing} />
            ) : (
              <Card>
                <CardTitle icon={Users}>Shared by {personName(record?.ownerLabel)}</CardTitle>
                <p className="text-sm text-text-secondary">
                  You can see where it&apos;s parked and save spots for it.
                  {others.length > 0 && ` Also shared with ${others.map((m) => m.label).join(", ")}.`}
                </p>
                <Button variant="danger" className="mt-3 w-full" onClick={() => setConfirm("leave")}>
                  Stop using this car
                </Button>
              </Card>
            ))}

          {deletable && (
            <div className="text-center">
              <Button variant="ghost" size="sm" className="text-error-ink!" onClick={() => setConfirm("delete")}>
                <Trash2 aria-hidden className="size-4" />
                Delete vehicle
              </Button>
            </div>
          )}
        </div>
      )}

      <Sheet open={editing && Boolean(choice)} onClose={() => setEditing(false)} title="Name and number plate">
        {choice && (
          <VehicleForm
            key={String(editing)}
            initial={{ name: choice.name, plate: choice.plate }}
            submitLabel="Save"
            onSubmit={async (details) => {
              const saved = await saveVehicle(choice.id, details);
              setEditing(false);
              toast("Saved");
              if (saved.id !== choice.id) router.replace(`/vehicle?id=${saved.id}`, { scroll: false });
            }}
          />
        )}
      </Sheet>
      <ConfirmSheet
        open={confirm === "delete"}
        title={`Delete ${choice?.name}?`}
        message={
          record?.members.length
            ? "The people you share it with will no longer see it. Your parking history is kept."
            : "Your parking history is kept."
        }
        confirmLabel="Delete"
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => void removeAndClose(() => deleteVehicle(record!.id), `${choice!.name} deleted`)}
      />
      <ConfirmSheet
        open={confirm === "leave"}
        title={`Stop using ${choice?.name}?`}
        message="It and its spots disappear from your app. To get it back you'd need a new invite."
        confirmLabel="Stop using it"
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => void removeAndClose(() => sharing!.leave(record!.id), "Done")}
      />
    </Screen>
  );
}
