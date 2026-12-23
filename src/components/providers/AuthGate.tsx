"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { config } from "@/lib/config";
import { finishIntro, useIntro } from "@/lib/intro";
import { inviteCode, keepInvite } from "@/lib/invite";
import { AuthScreen } from "../auth/AuthScreen";
import { Parky } from "../brand/Parky";
import { Intro } from "../intro/Intro";
import { cardClass } from "../ui/Card";
import { useParking } from "./ParkingProvider";

function Splash() {
  return (
    <div role="status" aria-label="Loading ParkFinder" className="grid min-h-dvh place-items-center">
      <Parky mood="loading" className="h-32 w-36" />
    </div>
  );
}

function SetupProblem() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className={`${cardClass} p-6`}>
        <Parky mood="confused" className="mb-3 h-28 w-32" />
        <h1 className="text-xl font-bold">Supabase settings need attention</h1>
        <p role="alert" className="mt-2 rounded-2xl bg-warning/10 px-4 py-3 text-sm ring-1 ring-warning/30 wrap-break-word">
          {config.problem}
        </p>
        <p className="mt-4 text-text-secondary">
          Fix the environment variables in Vercel (Project → Settings → Environment Variables) or in{" "}
          <code>.env.local</code>, then redeploy. The README walks through it.
        </p>
      </div>
    </main>
  );
}

/** Decides what comes before the app: the introduction, then sign-in when Supabase is connected. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { mode, account, recovering } = useParking();
  const pathname = usePathname();
  const router = useRouter();
  const intro = useIntro();

  useEffect(() => {
    if (recovering && pathname !== "/reset-password") router.replace("/reset-password");
  }, [recovering, pathname, router]);

  // An invite link: keep it through the introduction, signing up and confirming an email.
  useEffect(() => {
    if (pathname !== "/join") return;
    const read = () => {
      const code = inviteCode(window.location.hash);
      if (code) keepInvite(code);
    };
    read();
    // A second link opened on top of this page only changes the part after "#".
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);

  if (mode === "misconfigured") return <SetupProblem />;
  if (intro === null) return <Splash />;
  // Never interrupt someone who came from a password-reset email.
  if (intro !== "done" && !recovering && pathname !== "/reset-password") {
    return <Intro replay={intro === "replay"} onDone={finishIntro} />;
  }
  if (account.status === "loading") return <Splash />;
  if (account.status === "signed-out") return <AuthScreen />;
  return children;
}
