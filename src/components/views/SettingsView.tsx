"use client";

import {
  Bell,
  Car,
  CircleHelp,
  Ellipsis,
  EllipsisVertical,
  ImageIcon,
  LocateFixed,
  LogOut,
  Map as MapIcon,
  Moon,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Type,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNow } from "@/hooks/useNow";
import { useInstall } from "@/lib/install";
import { formatWhen } from "@/lib/format";
import { replayIntro } from "@/lib/intro";
import { notificationState, notify, requestNotifications, type NotificationState } from "@/lib/reminders";
import { canScheduleReminders } from "@/lib/scheduled-reminders";
import { setTextSize, useTextSize, type TextSize } from "@/lib/text-size";
import { setThemeChoice, useThemeChoice } from "@/lib/theme";
import { Parky } from "../brand/Parky";
import { PageHeader, Screen } from "../layout/Screen";
import { useParking } from "../providers/ParkingProvider";
import { Button, buttonClass } from "../ui/Button";
import { cardClass } from "../ui/Card";
import { ConfirmSheet } from "../ui/Sheet";
import { Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";
import { useVehicles } from "../vehicles/useVehicles";

type Confirm = "sign-out" | "clear" | "delete-account" | null;

/** One setting: icon, what it is, and room for its buttons. */
function Row({ icon: Icon, title, children }: { icon: typeof Bell; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3.5 py-4 first:pt-0 last:pb-0">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-light text-link">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-bold">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-bold tracking-[0.14em] text-text-secondary uppercase">{title}</h2>
      <div className={`${cardClass} divide-y divide-border p-4`}>{children}</div>
    </section>
  );
}

export function SettingsView() {
  const { account, ready, sync, pendingCount, syncNow, signOut, deleteAccount, clearRecords, sessions, favourites } =
    useParking();
  const toast = useToast();
  const router = useRouter();
  const now = useNow();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>, message: string) {
    setBusy(true);
    try {
      await task();
      toast(message);
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const header = <PageHeader title="Settings" />;

  if (!ready) {
    return (
      <Screen header={header}>
        <Spinner />
      </Screen>
    );
  }

  const signedIn = account.status === "signed-in";
  const email = signedIn ? (account.email ?? "Signed in") : "";
  const admin = account.status === "signed-in" && account.admin;
  const syncText =
    sync?.status === "syncing"
      ? "Syncing…"
      : sync?.status === "offline"
        ? "Offline — changes are saved on this phone and upload later."
        : sync?.status === "error"
          ? `Sync problem: ${sync.error}`
          : sync?.lastSyncedAt
            ? `Backed up ${formatWhen(sync.lastSyncedAt, now || undefined)}`
            : "Waiting to sync";
  const syncDot =
    sync?.status === "error"
      ? "bg-error"
      : sync?.status === "offline" || pendingCount > 0
        ? "bg-warning"
        : sync?.lastSyncedAt
          ? "bg-success"
          : "bg-secondary";

  return (
    <Screen header={header}>
      <div className="space-y-6">
        {signedIn ? (
          <section aria-label="Account" className="rounded-card bg-navy p-4 text-white shadow-overlay">
            <div className="flex items-center gap-3.5">
              <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-white text-2xl font-extrabold text-navy uppercase">
                {email.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold wrap-break-word">{email}</p>
                <p className="flex items-start gap-2 text-sm text-navy-muted">
                  <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${syncDot}`} />
                  <span>
                    {syncText}
                    {pendingCount > 0 && ` · ${pendingCount} waiting to upload`}
                  </span>
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="primary" loading={sync?.status === "syncing"} onClick={() => void syncNow()}>
                {sync?.status !== "syncing" && <RefreshCw aria-hidden className="size-4.5" />}
                Sync now
              </Button>
              <Button variant="secondary" onClick={() => setConfirm("sign-out")}>
                <LogOut aria-hidden className="size-4.5" />
                Sign out
              </Button>
            </div>
          </section>
        ) : (
          <section aria-label="Your records" className={`${cardClass} p-4`}>
            <div className="flex items-center gap-2">
              <Parky mood="happy" className="h-20 w-22 shrink-0" />
              <p className="text-text-secondary">
                Your parking records and saved car parks are kept on this phone only. Clearing your browser&apos;s data
                deletes them.
              </p>
            </div>
            <Button
              variant="danger"
              className="mt-3 w-full"
              onClick={() => setConfirm("clear")}
              disabled={!sessions.length && !favourites.length}
            >
              <Trash2 aria-hidden className="size-4.5" />
              Delete all records
            </Button>
          </section>
        )}

        {admin && (
          <Group title="Admin">
            <Row icon={ShieldCheck} title="Users">
              <p className="text-sm text-text-secondary">
                Add, edit and delete accounts. Your own admin account can&apos;t be deleted.
              </p>
              <Link href="/admin" className={buttonClass("soft", "sm", "mt-3")}>
                Manage users
              </Link>
            </Row>
          </Group>
        )}

        <Group title="Your vehicles">
          <VehiclesRow />
        </Group>

        <Group title="App">
          <TextSizeRow />
          <AppearanceRow />
          <NotificationRow />
          <InstallRow />
          <Row icon={CircleHelp} title="How ParkFinder works">
            <p className="text-sm text-text-secondary">See the short introduction again.</p>
            <Button variant="soft" size="sm" className="mt-3" onClick={replayIntro}>
              Show introduction
            </Button>
          </Row>
        </Group>

        <Group title="Privacy">
          <Row icon={LocateFixed} title="Your location">
            <p className="text-sm text-text-secondary">
              Only read to save a spot, find car parks near you, or show how far you are from your car.
            </p>
          </Row>
          <Row icon={MapIcon} title="Search and maps">
            <p className="text-sm text-text-secondary">
              Searching happens on your phone. Map pictures come from OpenStreetMap, which sees the area shown.
            </p>
          </Row>
          <Row icon={ImageIcon} title="Photos">
            <p className="text-sm text-text-secondary">Resized and stripped of hidden camera data before saving.</p>
          </Row>
          {signedIn && (
            <Row icon={Users} title="Your account">
              <p className="text-sm text-text-secondary">
                Records and photos are backed up online with Supabase. Only you, and people you share a car with, can
                see them.
              </p>
            </Row>
          )}
        </Group>

        <div className="pb-2 text-center">
          {signedIn && !admin && (
            <Button variant="ghost" size="sm" className="text-error-ink!" onClick={() => setConfirm("delete-account")}>
              <Trash2 aria-hidden className="size-4" />
              Delete account
            </Button>
          )}
          <p className="mt-1 text-xs text-text-secondary">ParkFinder · version {process.env.NEXT_PUBLIC_BUILD_ID}</p>
        </div>
      </div>

      <ConfirmSheet
        open={confirm === "sign-out"}
        title="Sign out?"
        message={
          pendingCount > 0
            ? `${pendingCount} change(s) haven't been uploaded yet. If they can't upload now, they stay on this phone until you sign in again.`
            : "Your records stay safe in your account and are removed from this phone. Saved car parks stay on it, shown only to you."
        }
        confirmLabel="Sign out"
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() =>
          void run(async () => {
            await signOut();
            router.replace("/"); // so the next sign-in starts at home
          }, "Signed out")
        }
      />
      <ConfirmSheet
        open={confirm === "delete-account"}
        title="Delete your account?"
        message="Your account, parking records and photos will be deleted for good, along with the car parks saved on this phone. Cars you share stop being shared. This can't be undone."
        confirmLabel="Delete account"
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() =>
          void run(async () => {
            await deleteAccount();
            router.replace("/");
          }, "Account deleted")
        }
      />
      <ConfirmSheet
        open={confirm === "clear"}
        title="Delete all records?"
        message="Every parking record, saved car park and recent search on this device will be removed."
        confirmLabel="Delete everything"
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => void run(clearRecords, "All records deleted")}
      />
    </Screen>
  );
}

function VehiclesRow() {
  const { choices, several } = useVehicles();
  const { sharing } = useParking();
  return (
    <Row icon={Car} title="Vehicles">
      <p className="text-sm wrap-break-word text-text-secondary">
        {several
          ? choices.map((c) => c.name).join(", ")
          : `Add a second car or a motorbike${sharing ? ", or share your car with family" : ""}.`}
      </p>
      <Link href="/vehicles" className={buttonClass("soft", "sm", "mt-3")}>
        Manage vehicles
      </Link>
    </Row>
  );
}

const THEMES = [
  { id: "system", label: "Auto" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
] as const;

function AppearanceRow() {
  const choice = useThemeChoice();
  return (
    <Row icon={Moon} title="Appearance">
      <p className="text-sm text-text-secondary">Auto follows your phone&apos;s setting.</p>
      <div role="group" aria-label="Appearance" className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-background p-1">
        {THEMES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={choice === id}
            onClick={() => setThemeChoice(id)}
            className={`min-h-11 rounded-xl text-sm font-bold transition ${choice === id ? "bg-selected text-white shadow-card" : "text-text-secondary hover:text-text"}`}
          >
            {label}
          </button>
        ))}
      </div>
    </Row>
  );
}

const TEXT_SIZES: { id: TextSize; label: string; sample: string }[] = [
  { id: "normal", label: "Normal", sample: "Aa" },
  { id: "large", label: "Large", sample: "Aa" },
];

/** Normal or large writing across the whole app. */
function TextSizeRow() {
  const size = useTextSize();
  return (
    <Row icon={Type} title="Text size">
      <p className="text-sm text-text-secondary">Large makes everything in the app bigger and easier to read.</p>
      <div role="group" aria-label="Text size" className="mt-3 grid grid-cols-2 gap-2">
        {TEXT_SIZES.map(({ id, label, sample }) => (
          <button
            key={id}
            type="button"
            aria-pressed={size === id}
            onClick={() => setTextSize(id)}
            className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl font-bold transition ${
              size === id ? "bg-selected text-white shadow-card" : "bg-card text-text ring-1 ring-border hover:text-link"
            }`}
          >
            <span aria-hidden className={id === "large" ? "text-2xl" : "text-base"}>
              {sample}
            </span>
            {label}
          </button>
        ))}
      </div>
    </Row>
  );
}

function NotificationRow() {
  const toast = useToast();
  const [state, setState] = useState<NotificationState>(() => notificationState());

  return (
    <Row icon={Bell} title="Reminder alerts">
      <p className="text-sm text-text-secondary">
        {state === "granted"
          ? canScheduleReminders()
            ? "Alerts are on. Reminders you set will alert you at the right time, even with ParkFinder closed."
            : "Alerts are on. They show while ParkFinder is open or in the background. Add reminders to your calendar for an alert when it's closed."
          : state === "denied"
            ? "Alerts are blocked. Allow notifications for this site in your browser settings."
            : state === "unsupported"
              ? "This browser can't show alerts. On iPhone, add ParkFinder to your Home Screen first."
              : "Get an alert when it's time to head back to your car."}
      </p>
      {state === "default" && (
        <Button
          variant="soft"
          size="sm"
          className="mt-3"
          onClick={async () => {
            const result = await requestNotifications();
            setState(result);
            if (result === "granted") await notify("Alerts are on", "We'll remind you when you set a reminder.", "/", "parkfinder-alerts-on");
          }}
        >
          Turn on alerts
        </Button>
      )}
      {state === "granted" && (
        <Button
          variant="soft"
          size="sm"
          className="mt-3"
          onClick={async () => {
            await notify("Test alert", "This is how ParkFinder reminds you.", "/");
            toast("Test alert sent", "info");
          }}
        >
          Send a test alert
        </Button>
      )}
    </Row>
  );
}

function InstallRow() {
  const { platform, canPrompt, install } = useInstall();
  const { mode } = useParking();

  return (
    <Row icon={Smartphone} title="Install on your phone">
      {platform === "installed" ? (
        <p className="text-sm text-text-secondary">ParkFinder is installed. Open it from your home screen.</p>
      ) : canPrompt ? (
        <>
          <p className="text-sm text-text-secondary">Get a home screen icon that opens full screen, even with weak signal.</p>
          <Button variant="soft" size="sm" className="mt-3" onClick={() => void install()}>
            Install ParkFinder
          </Button>
        </>
      ) : platform === "ios" ? (
        <>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-text-secondary">
            <li>Open this page in Safari.</li>
            <li>
              Tap the <b>Share</b> button. On newer iPhones, tap{" "}
              <Ellipsis aria-label="the three dots" className="inline size-4" /> first.
            </li>
            <li>
              Choose <b>Add to Home Screen</b>, then <b>Add</b>.
            </li>
          </ol>
          {mode === "local" && (
            <p className="mt-3 text-sm text-text-secondary">
              Safari can delete spots saved here if you don&apos;t open ParkFinder for about a week. The Home Screen
              version isn&apos;t affected, but it starts empty.
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-text-secondary">
          Open your browser menu <EllipsisVertical aria-label="(three dots)" className="inline size-4" /> and choose{" "}
          <b>Install app</b> or <b>Add to Home screen</b>.
        </p>
      )}
    </Row>
  );
}
