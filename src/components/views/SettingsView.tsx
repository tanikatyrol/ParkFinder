"use client";

import { Bell, CircleHelp, Database, Ellipsis, EllipsisVertical, LogOut, RefreshCw, ShieldCheck, Smartphone, Trash2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNow } from "@/hooks/useNow";
import { useInstall } from "@/lib/install";
import { formatDateTime } from "@/lib/format";
import { replayIntro } from "@/lib/intro";
import { notificationState, notify, requestNotifications, type NotificationState } from "@/lib/reminders";
import { Screen } from "../layout/Screen";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { Card, CardTitle } from "../ui/Card";
import { ConfirmSheet } from "../ui/Sheet";
import { Spinner } from "../ui/States";
import { useToast } from "../ui/Toast";

type Confirm = "sign-out" | "clear" | "delete-account" | null;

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

  const header = (
    <header className="px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-3">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
    </header>
  );

  if (!ready) {
    return (
      <Screen header={header}>
        <Spinner />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <div className="space-y-4">
        {account.status === "signed-in" ? (
          <Card>
            <CardTitle icon={UserRound}>Account</CardTitle>
            <p className="font-semibold wrap-break-word">{account.email ?? "Signed in"}</p>
            <p className="mt-1 text-sm text-text-secondary">
              {sync?.status === "syncing"
                ? "Syncing…"
                : sync?.status === "offline"
                  ? "Offline — changes are saved on this phone and upload later."
                  : sync?.status === "error"
                    ? `Sync problem: ${sync.error}`
                    : sync?.lastSyncedAt
                      ? `Backed up ${formatDateTime(sync.lastSyncedAt, now || undefined)}`
                      : "Waiting to sync"}
              {pendingCount > 0 && ` · ${pendingCount} waiting to upload`}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="soft" loading={sync?.status === "syncing"} onClick={() => void syncNow()}>
                {sync?.status !== "syncing" && <RefreshCw aria-hidden className="size-4.5" />}
                Sync now
              </Button>
              <Button variant="secondary" onClick={() => setConfirm("sign-out")}>
                <LogOut aria-hidden className="size-4.5" />
                Sign out
              </Button>
            </div>
            <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setConfirm("delete-account")}>
              <Trash2 aria-hidden className="size-4" />
              Delete account
            </Button>
          </Card>
        ) : (
          <Card>
            <CardTitle icon={Database}>Your records</CardTitle>
            <p className="text-text-secondary">
              Your parking records and saved car parks are kept on this phone only. Clearing your browser&apos;s data
              deletes them.
            </p>
            <Button
              variant="danger"
              className="mt-4 w-full"
              onClick={() => setConfirm("clear")}
              disabled={!sessions.length && !favourites.length}
            >
              <Trash2 aria-hidden className="size-4.5" />
              Delete all records
            </Button>
          </Card>
        )}

        <NotificationCard />
        <InstallCard />

        <Card>
          <CardTitle icon={CircleHelp}>How ParkFinder works</CardTitle>
          <p className="text-text-secondary">See the short introduction again.</p>
          <Button variant="soft" className="mt-4 w-full" onClick={replayIntro}>
            Show introduction
          </Button>
        </Card>

        <Card>
          <CardTitle icon={ShieldCheck}>Privacy</CardTitle>
          <ul className="list-disc space-y-1.5 pl-5 text-text-secondary">
            <li>Your location is only read to save a spot, find car parks near you, or show how far you are from your car.</li>
            <li>Searching happens on your phone. Map pictures come from OpenStreetMap, which sees the area shown.</li>
            <li>Photos are resized and stripped of hidden camera data before saving.</li>
            {account.status === "signed-in" && (
              <li>Your records and photos are backed up online with Supabase. Other users can&apos;t see them.</li>
            )}
          </ul>
        </Card>
        <p className="pb-2 text-center text-xs text-text-secondary">ParkFinder · version {process.env.NEXT_PUBLIC_BUILD_ID}</p>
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
        message="Your account, parking records and photos will be deleted for good, along with the car parks saved on this phone. This can't be undone."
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
        message="Every parking record and saved car park on this device will be removed."
        confirmLabel="Delete everything"
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => void run(clearRecords, "All records deleted")}
      />
    </Screen>
  );
}

function NotificationCard() {
  const toast = useToast();
  const [state, setState] = useState<NotificationState>(() => notificationState());

  return (
    <Card>
      <CardTitle icon={Bell}>Reminder alerts</CardTitle>
      <p className="text-text-secondary">
        {state === "granted"
          ? "Alerts are on. They show while ParkFinder is open or in the background."
          : state === "denied"
            ? "Alerts are blocked. Allow notifications for this site in your browser settings."
            : state === "unsupported"
              ? "This browser can't show alerts. On iPhone, add ParkFinder to your Home Screen first."
              : "Get an alert when it's time to head back to your car."}
      </p>
      {state === "default" && (
        <Button
          variant="soft"
          className="mt-4 w-full"
          onClick={async () => {
            const result = await requestNotifications();
            setState(result);
            if (result === "granted") await notify("Alerts are on", "We'll remind you when you set a reminder.", "/");
          }}
        >
          Turn on alerts
        </Button>
      )}
      {state === "granted" && (
        <Button
          variant="ghost"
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
    </Card>
  );
}

function InstallCard() {
  const { platform, canPrompt, install } = useInstall();
  const { mode } = useParking();

  return (
    <Card>
      <CardTitle icon={Smartphone}>Install on your phone</CardTitle>
      {platform === "installed" ? (
        <p className="text-text-secondary">ParkFinder is installed. Open it from your home screen.</p>
      ) : canPrompt ? (
        <>
          <p className="text-text-secondary">Get a home screen icon that opens full screen, even with weak signal.</p>
          <Button variant="soft" className="mt-4 w-full" onClick={() => void install()}>
            Install ParkFinder
          </Button>
        </>
      ) : platform === "ios" ? (
        <>
          <ol className="list-decimal space-y-1.5 pl-5 text-text-secondary">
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
        <p className="text-text-secondary">
          Open your browser menu <EllipsisVertical aria-label="(three dots)" className="inline size-4" /> and choose{" "}
          <b>Install app</b> or <b>Add to Home screen</b>.
        </p>
      )}
    </Card>
  );
}
