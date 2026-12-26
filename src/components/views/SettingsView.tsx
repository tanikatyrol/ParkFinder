"use client";

import {
  Bell,
  Car,
  CircleHelp,
  ImageIcon,
  Languages,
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
import { LOCALES, type Locale } from "@/lib/i18n/locales";
import type { MessageKey } from "@/lib/i18n/messages";
import { setLocale, tNow, useLocale, useT } from "@/lib/i18n/store";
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

const bold = (text: string) => <b key={text}>{text}</b>;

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
  const t = useT();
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

  const header = <PageHeader title={t("settings.title")} />;

  if (!ready) {
    return (
      <Screen header={header}>
        <Spinner />
      </Screen>
    );
  }

  const signedIn = account.status === "signed-in";
  const email = signedIn ? (account.email ?? t("settings.signedIn")) : "";
  const admin = account.status === "signed-in" && account.admin;
  const syncText =
    sync?.status === "syncing"
      ? t("settings.syncing")
      : sync?.status === "offline"
        ? t("settings.offline")
        : sync?.status === "error"
          ? t("settings.syncProblem", { error: sync.error ?? "" })
          : sync?.lastSyncedAt
            ? t("settings.backedUp", { when: formatWhen(sync.lastSyncedAt, now || undefined) })
            : t("settings.waitingSync");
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
          <section aria-label={t("settings.accountAria")} className="rounded-card bg-navy p-4 text-white shadow-overlay">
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
                    {pendingCount > 0 && t.plural("settings.pending", pendingCount)}
                  </span>
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="primary" loading={sync?.status === "syncing"} onClick={() => void syncNow()}>
                {sync?.status !== "syncing" && <RefreshCw aria-hidden className="size-4.5" />}
                {t("settings.syncNow")}
              </Button>
              <Button variant="secondary" onClick={() => setConfirm("sign-out")}>
                <LogOut aria-hidden className="size-4.5" />
                {t("settings.signOut")}
              </Button>
            </div>
          </section>
        ) : (
          <section aria-label={t("settings.yourRecords")} className={`${cardClass} p-4`}>
            <div className="flex items-center gap-2">
              <Parky mood="happy" className="h-20 w-22 shrink-0" />
              <p className="text-text-secondary">
                {t("settings.localNote")}
              </p>
            </div>
            <Button
              variant="danger"
              className="mt-3 w-full"
              onClick={() => setConfirm("clear")}
              disabled={!sessions.length && !favourites.length}
            >
              <Trash2 aria-hidden className="size-4.5" />
              {t("settings.deleteAll")}
            </Button>
          </section>
        )}

        {admin && (
          <Group title={t("settings.admin")}>
            <Row icon={ShieldCheck} title={t("settings.users")}>
              <p className="text-sm text-text-secondary">{t("settings.usersBody")}</p>
              <Link href="/admin" className={buttonClass("soft", "sm", "mt-3")}>
                {t("settings.manageUsers")}
              </Link>
            </Row>
          </Group>
        )}

        <Group title={t("settings.yourVehicles")}>
          <VehiclesRow />
        </Group>

        <Group title={t("settings.app")}>
          <TextSizeRow />
          <AppearanceRow />
          <LanguageRow />
          <NotificationRow />
          <InstallRow />
          <Row icon={CircleHelp} title={t("settings.howTitle")}>
            <p className="text-sm text-text-secondary">{t("settings.howBody")}</p>
            <Button variant="soft" size="sm" className="mt-3" onClick={replayIntro}>
              {t("settings.showIntro")}
            </Button>
          </Row>
        </Group>

        <Group title={t("settings.privacy")}>
          <Row icon={LocateFixed} title={t("settings.locationTitle")}>
            <p className="text-sm text-text-secondary">{t("settings.locationBody")}</p>
          </Row>
          <Row icon={MapIcon} title={t("settings.searchTitle")}>
            <p className="text-sm text-text-secondary">{t("settings.searchBody")}</p>
          </Row>
          <Row icon={ImageIcon} title={t("settings.photosTitle")}>
            <p className="text-sm text-text-secondary">{t("settings.photosBody")}</p>
          </Row>
          {signedIn && (
            <Row icon={Users} title={t("settings.accountTitle")}>
              <p className="text-sm text-text-secondary">{t("settings.accountBody")}</p>
            </Row>
          )}
        </Group>

        <div className="pb-2 text-center">
          {signedIn && !admin && (
            <Button variant="ghost" size="sm" className="text-error-ink!" onClick={() => setConfirm("delete-account")}>
              <Trash2 aria-hidden className="size-4" />
              {t("settings.deleteAccount")}
            </Button>
          )}
          <p className="mt-1 text-xs text-text-secondary">{t("settings.version", { build: process.env.NEXT_PUBLIC_BUILD_ID ?? "" })}</p>
        </div>
      </div>

      <ConfirmSheet
        open={confirm === "sign-out"}
        title={t("settings.signOutTitle")}
        message={pendingCount > 0 ? t.plural("settings.signOutPending", pendingCount) : t("settings.signOutSafe")}
        confirmLabel={t("settings.signOut")}
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() =>
          void run(async () => {
            await signOut();
            router.replace("/"); // so the next sign-in starts at home
          }, t("settings.signedOut"))
        }
      />
      <ConfirmSheet
        open={confirm === "delete-account"}
        title={t("settings.deleteTitle")}
        message={t("settings.deleteBody")}
        confirmLabel={t("settings.deleteAccount")}
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() =>
          void run(async () => {
            await deleteAccount();
            router.replace("/");
          }, t("settings.accountDeleted"))
        }
      />
      <ConfirmSheet
        open={confirm === "clear"}
        title={t("settings.clearTitle")}
        message={t("settings.clearBody")}
        confirmLabel={t("settings.deleteEverything")}
        busy={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => void run(clearRecords, t("settings.allDeleted"))}
      />
    </Screen>
  );
}

function VehiclesRow() {
  const t = useT();
  const { choices, several } = useVehicles();
  const { sharing } = useParking();
  return (
    <Row icon={Car} title={t("settings.vehicles")}>
      <p className="text-sm wrap-break-word text-text-secondary">
        {several
          ? choices.map((c) => c.name).join(", ")
          : t(sharing ? "settings.addSecondShare" : "settings.addSecond")}
      </p>
      <Link href="/vehicles" className={buttonClass("soft", "sm", "mt-3")}>
        {t("settings.manageVehicles")}
      </Link>
    </Row>
  );
}

const THEMES: { id: "system" | "light" | "dark"; label: MessageKey }[] = [
  { id: "system", label: "settings.auto" },
  { id: "light", label: "settings.light" },
  { id: "dark", label: "settings.dark" },
];

function AppearanceRow() {
  const t = useT();
  const choice = useThemeChoice();
  return (
    <Row icon={Moon} title={t("settings.appearance")}>
      <p className="text-sm text-text-secondary">{t("settings.appearanceBody")}</p>
      <div role="group" aria-label={t("settings.appearanceAria")} className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-background p-1">
        {THEMES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={choice === id}
            onClick={() => setThemeChoice(id)}
            className={`min-h-11 rounded-xl text-sm font-bold transition ${choice === id ? "bg-selected text-white shadow-card" : "text-text-secondary hover:text-text"}`}
          >
            {t(label)}
          </button>
        ))}
      </div>
    </Row>
  );
}

const TEXT_SIZES: { id: TextSize; label: MessageKey; sample: string }[] = [
  { id: "normal", label: "settings.normal", sample: "Aa" },
  { id: "large", label: "settings.large", sample: "Aa" },
];

/** Language picker: each language is named in its own script, so it can be found even by someone who cannot read the current one. */
function LanguageRow() {
  const t = useT();
  const locale = useLocale();
  return (
    <Row icon={Languages} title={t("settings.language")}>
      <p className="text-sm text-text-secondary">{t("settings.languageBody")}</p>
      <div role="group" aria-label={t("settings.languageLabel")} className="mt-3 grid grid-cols-2 gap-2">
        {LOCALES.map(({ code, native, tag }) => (
          <button
            key={code}
            type="button"
            lang={tag}
            aria-pressed={locale === code}
            onClick={() => setLocale(code as Locale)}
            className={`min-h-11 rounded-2xl px-3 font-bold transition ${
              locale === code ? "bg-selected text-white shadow-card" : "bg-card text-text ring-1 ring-border hover:text-link"
            }`}
          >
            {native}
          </button>
        ))}
      </div>
    </Row>
  );
}

/** Normal or large writing across the whole app. */
function TextSizeRow() {
  const t = useT();
  const size = useTextSize();
  return (
    <Row icon={Type} title={t("settings.textSize")}>
      <p className="text-sm text-text-secondary">{t("settings.textSizeBody")}</p>
      <div role="group" aria-label={t("settings.textSizeAria")} className="mt-3 grid grid-cols-2 gap-2">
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
            {t(label)}
          </button>
        ))}
      </div>
    </Row>
  );
}

function NotificationRow() {
  const t = useT();
  const toast = useToast();
  const [state, setState] = useState<NotificationState>(() => notificationState());

  return (
    <Row icon={Bell} title={t("settings.reminderAlerts")}>
      <p className="text-sm text-text-secondary">
        {state === "granted"
          ? canScheduleReminders()
            ? t("settings.alertsOnNative")
            : t("settings.alertsOnCalendar")
          : state === "denied"
            ? t("settings.alertsBlocked")
            : state === "unsupported"
              ? t("settings.alertsUnsupported")
              : t("settings.alertsAsk")}
      </p>
      {state === "default" && (
        <Button
          variant="soft"
          size="sm"
          className="mt-3"
          onClick={async () => {
            const result = await requestNotifications();
            setState(result);
            if (result === "granted") await notify(tNow("settings.alertsOnTitle"), tNow("settings.alertsOnBody"), "/", "parkfinder-alerts-on");
          }}
        >
          {t("settings.turnOnAlerts")}
        </Button>
      )}
      {state === "granted" && (
        <Button
          variant="soft"
          size="sm"
          className="mt-3"
          onClick={async () => {
            await notify(tNow("settings.testAlert"), tNow("settings.testBody"), "/");
            toast(t("settings.testSent"), "info");
          }}
        >
          {t("settings.sendTest")}
        </Button>
      )}
    </Row>
  );
}

function InstallRow() {
  const t = useT();
  const { platform, canPrompt, install } = useInstall();
  const { mode } = useParking();

  return (
    <Row icon={Smartphone} title={t("settings.installTitle")}>
      {platform === "installed" ? (
        <p className="text-sm text-text-secondary">{t("settings.installed")}</p>
      ) : canPrompt ? (
        <>
          <p className="text-sm text-text-secondary">{t("settings.installBody")}</p>
          <Button variant="soft" size="sm" className="mt-3" onClick={() => void install()}>
            {t("settings.installApp")}
          </Button>
        </>
      ) : platform === "ios" ? (
        <>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-text-secondary">
            <li>{t("settings.iosStep1")}</li>
            <li>{t.rich("settings.iosStep2", bold)}</li>
            <li>{t.rich("settings.iosStep3", bold)}</li>
          </ol>
          {mode === "local" && (
            <p className="mt-3 text-sm text-text-secondary">{t("settings.iosWarn")}</p>
          )}
        </>
      ) : (
        <p className="text-sm text-text-secondary">{t.rich("settings.otherBrowser", bold)}</p>
      )}
    </Row>
  );
}
