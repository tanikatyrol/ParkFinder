"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authErrorMessage } from "@/lib/auth-errors";
import { getSupabase } from "@/lib/supabase/client";
import { PasswordField } from "../auth/AuthScreen";
import { Screen, TopBar } from "../layout/Screen";
import { useParking } from "../providers/ParkingProvider";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { useToast } from "../ui/Toast";

export function ResetPasswordView() {
  const { mode, finishRecovery } = useParking();
  const router = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await getSupabase().auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    finishRecovery();
    toast("Password updated");
    router.replace("/");
  }

  return (
    <Screen nav={false} header={<TopBar title="New password" />}>
      <Card className="mt-2">
        {mode !== "cloud" ? (
          <p className="text-text-secondary">Accounts aren&apos;t set up yet, so there is no password to change.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {error && (
              <p role="alert" className="rounded-2xl bg-error/10 px-4 py-3 text-sm text-error ring-1 ring-error/30">
                {error}
              </p>
            )}
            <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" />
            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>
              Save new password
            </Button>
          </form>
        )}
      </Card>
    </Screen>
  );
}
