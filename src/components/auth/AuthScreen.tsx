"use client";

import { Eye, EyeOff, MailCheck } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { authErrorMessage, linkError } from "@/lib/auth-errors";
import { useKeptInvite } from "@/lib/invite";
import { getSupabase, homeAddress } from "@/lib/supabase/client";
import { Logo } from "../brand/Logo";
import { Parky } from "../brand/Parky";
import { Button } from "../ui/Button";
import { cardClass } from "../ui/Card";
import { inputClass } from "../ui/ChipSelect";
import { GOOGLE_ATTEMPT, GoogleButton, useGoogleEnabled } from "./GoogleSignIn";

type Mode = "sign-in" | "sign-up" | "forgot";

export const fieldClass = `${inputClass} min-h-13`;

export function PasswordField({
  value,
  onChange,
  autoComplete,
  label,
  optional,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  label: string;
  optional?: boolean;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-text-secondary">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required={!optional}
          minLength={6}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          className={`${fieldClass} pr-13`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-text-secondary transition-colors hover:text-link"
        >
          {visible ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
        </button>
      </div>
    </div>
  );
}

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    linkError(window.location.hash, sessionStorage.getItem(GOOGLE_ATTEMPT) !== null),
  );
  const [sent, setSent] = useState<string | null>(null);
  const emailId = useId();
  const google = useGoogleEnabled();
  const invited = useKeptInvite() !== null;

  useEffect(() => {
    // The message is on screen now: don't keep the error in the address bar.
    sessionStorage.removeItem(GOOGLE_ATTEMPT);
    if (linkError(window.location.hash)) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setSent(null);
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSent(null);
    setBusy(true);
    const auth = getSupabase().auth;
    const address = email.trim();
    try {
      if (mode === "sign-in") {
        const { error } = await auth.signInWithPassword({ email: address, password });
        if (error) throw error;
      } else if (mode === "sign-up") {
        const { data, error } = await auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: homeAddress() },
        });
        if (error) throw error;
        // With email confirmation on, Supabase hides whether the account exists.
        if (data.user && data.user.identities?.length === 0) {
          throw Object.assign(new Error("exists"), { code: "user_already_exists" });
        }
        if (!data.session) {
          setSent(`Almost done! We sent a confirmation link to ${address}. Open it, then sign in.`);
          setMode("sign-in");
        }
      } else {
        const { error } = await auth.resetPasswordForEmail(address, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent(`If ${address} has an account, a reset link is on its way.`);
      }
    } catch (problem) {
      // An account made with Google has no password, so the email form can't open it.
      const { code } = problem as { code?: string };
      const tryGoogle = google && ["invalid_credentials", "user_already_exists", "email_exists"].includes(code ?? "");
      setError(authErrorMessage(problem as Error) + (tryGoogle ? " If you use Google, tap Continue with Google." : ""));
    } finally {
      setBusy(false);
    }
  }

  const titles = { "sign-in": "Sign in", "sign-up": "Create account", forgot: "Reset password" };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md animate-rise flex-col justify-center px-4 py-8">
      <div className="mb-5 flex flex-col items-center text-center">
        <Parky mood={error ? "confused" : sent ? "happy" : "welcome"} className="mb-1 h-32 w-36" />
        <h1>
          <Logo />
        </h1>
        <p className="mt-1.5 text-text-secondary">Never forget where you parked.</p>
      </div>

      {invited && (
        <p role="status" className="mb-4 rounded-2xl bg-blue-light px-4 py-3 text-center text-sm font-semibold ring-1 ring-blue/25">
          To join the car you&apos;ve been invited to, sign in or create an account.
        </p>
      )}

      <div className={`${cardClass} p-5`}>
        {google && mode !== "forgot" && (
          <>
            <GoogleButton
              onError={(message) => {
                setSent(null);
                setError(message);
              }}
            />
            <p className="my-4 flex items-center gap-3 text-sm text-text-secondary before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
              or use email
            </p>
          </>
        )}

        {mode !== "forgot" ? (
          <div role="tablist" aria-label="Sign in or create account" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-background p-1">
            {(["sign-in", "sign-up"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={mode === tab}
                onClick={() => switchMode(tab)}
                className={`min-h-11 rounded-xl text-sm font-bold transition ${mode === tab ? "bg-card text-link shadow-card" : "text-text-secondary hover:text-text"}`}
              >
                {titles[tab]}
              </button>
            ))}
          </div>
        ) : (
          <div className="mb-5">
            <h2 className="text-xl font-bold">Reset password</h2>
            <p className="text-sm text-text-secondary">We&apos;ll email you a link to choose a new one.</p>
          </div>
        )}

        {sent && (
          <p role="status" className="mb-4 flex animate-rise gap-2.5 rounded-2xl bg-success/10 px-4 py-3 text-sm ring-1 ring-success/30">
            <MailCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success-ink" />
            <span className="min-w-0 wrap-break-word">{sent}</span>
          </p>
        )}
        {error && (
          <p role="alert" className="mb-4 animate-rise rounded-2xl bg-error/10 px-4 py-3 text-sm text-error-ink ring-1 ring-error/30">
            {error}
          </p>
        )}

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor={emailId} className="mb-1.5 block text-sm font-semibold text-text-secondary">
              Email
            </label>
            <input
              id={emailId}
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              className={fieldClass}
            />
          </div>
          {mode !== "forgot" && (
            <PasswordField
              label={mode === "sign-up" ? "Password (at least 6 characters)" : "Password"}
              value={password}
              onChange={setPassword}
              autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            />
          )}
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>
            {mode === "forgot" ? "Send reset link" : titles[mode]}
          </Button>
        </form>

        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={() => switchMode(mode === "forgot" ? "sign-in" : "forgot")}
            className="min-h-11 rounded-lg px-3 text-sm font-semibold text-link hover:text-link-hover"
          >
            {mode === "forgot" ? "Back to sign in" : "Forgot password?"}
          </button>
        </div>
      </div>

      <p className="mt-5 text-center text-sm text-text-secondary">Only you, and people you share a car with, can see your records.</p>
    </main>
  );
}
