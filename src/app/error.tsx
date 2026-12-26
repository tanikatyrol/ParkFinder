"use client";

import { useEffect } from "react";
import { useT } from "@/lib/i18n/store";
import { ErrorState } from "@/components/ui/States";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center">
      <ErrorState message={t("states.hitProblem")} onRetry={reset} />
    </main>
  );
}
