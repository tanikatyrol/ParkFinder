"use client";

import { TriangleAlert } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { config } from "@/lib/config";
import { AuthScreen } from "../auth/AuthScreen";
import { LogoMark } from "../brand/Logo";
import { useParking } from "./ParkingProvider";

function Splash() {
  return (
    <div role="status" aria-label="Loading ParkFinder" className="grid min-h-dvh place-items-center">
      <LogoMark className="size-20 animate-pulse" />
    </div>
  );
}

function SetupProblem() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="rounded-4xl bg-white p-6 shadow-card">
        <TriangleAlert aria-hidden className="mb-3 size-9 text-amber-500" />
        <h1 className="text-xl font-bold">Supabase settings need attention</h1>
        <p role="alert" className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {config.problem}
        </p>
        <p className="mt-4 text-muted">
          Fix the environment variables in Vercel (Project → Settings → Environment Variables) or in{" "}
          <code>.env.local</code>, then redeploy. The README walks through it.
        </p>
      </div>
    </main>
  );
}

/** Shows sign-in when Supabase is connected and nobody is signed in. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { mode, account, recovering } = useParking();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (recovering && pathname !== "/reset-password") router.replace("/reset-password");
  }, [recovering, pathname, router]);

  if (mode === "misconfigured") return <SetupProblem />;
  if (account.status === "loading") return <Splash />;
  if (account.status === "signed-out") return <AuthScreen />;
  return children;
}
