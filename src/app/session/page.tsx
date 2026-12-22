import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionView } from "@/components/views/SessionView";
import { Spinner } from "@/components/ui/States";

export const metadata: Metadata = { title: "Parking record" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <SessionView />
    </Suspense>
  );
}
