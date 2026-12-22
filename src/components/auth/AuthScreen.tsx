"use client";

import { Eye, EyeOff, MailCheck } from "lucide-react";
import { useId, useState } from "react";
import { authErrorMessage, linkError } from "@/lib/auth-errors";
import { getSupabase } from "@/lib/supabase/client";
import { LogoMark } from "../brand/Logo";
import { Button } from "../ui/Button";

type Mode = "sign-in" | "sign-up" | "forgot";

export const fieldClass =
  "min-h-13 w-full rounded-2xl bg-canvas px-4 ring-1 ring-line placeholder:text-muted/80 focus:bg-white";

export function PasswordField({
  value,
  onChange,
  autoComplete,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  label: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required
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
          className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-xl text-muted"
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
  const [error, setError] = useState<string | null>(() => linkError(window.location.hash));
  const [sent, setSent] = useState<string | null>(null);
  const emailId = useId();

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
          options: { emailRedirectTo: window.location.origin },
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
      setError(authErrorMessage(problem as Error));
    } finally {
      setBusy(false);
    }
  }

  const titles = { "sign-in": "Sign in", "sign-up": "Create account", forgot: "Reset password" };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md animate-rise flex-col justify-center px-5 py-10">
      <div className="mb-7 text-center">
        <LogoMark className="mx-auto mb-4 size-20" />
        <h1 className="text-3xl font-bold tracking-tight text-navy-900">
          Park<span className="text-accent">Finder</span>
        </h1>
        <p className="mt-1.5 text-muted">Never forget where you parked.</p>
      </div>

      <div className="rounded-4xl bg-white p-6 shadow-card">
        {mode !== "forgot" ? (
          <div role="tablist" aria-label="Sign in or create account" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-canvas p-1">
            {(["sign-in", "sign-up"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={mode === tab}
                onClick={() => switchMode(tab)}
                className={`min-h-11 rounded-xl text-sm font-bold transition ${mode === tab ? "bg-white text-ink shadow-card" : "text-muted"}`}
              >
                {titles[tab]}
              </button>
            ))}
          </div>
        ) : (
          <div className="mb-5">
            <h2 className="text-xl font-bold">Reset password</h2>
            <p className="text-sm text-muted">We&apos;ll email you a link to choose a new one.</p>
          </div>
        )}

        {sent && (
          <p role="status" className="mb-4 flex gap-2.5 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <MailCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
            {sent}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor={emailId} className="mb-1.5 block text-sm font-semibold text-muted">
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
          <Button type="submit" variant="accent" size="lg" className="w-full" loading={busy}>
            {mode === "forgot" ? "Send reset link" : titles[mode]}
          </Button>
        </form>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => switchMode(mode === "forgot" ? "sign-in" : "forgot")}
            className="rounded-lg p-2 text-sm font-semibold text-accent"
          >
            {mode === "forgot" ? "Back to sign in" : "Forgot password?"}
          </button>
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-muted">Your parking records are private to your account.</p>
    </main>
  );
}
