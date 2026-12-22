"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/States";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center">
      <ErrorState message="ParkFinder hit a problem. Your saved records are safe on this device." onRetry={reset} />
    </main>
  );
}
