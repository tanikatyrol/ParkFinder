import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui/States";
import { SaveView } from "@/components/views/SaveView";

export const metadata: Metadata = { title: "Save My Parking" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <SaveView />
    </Suspense>
  );
}
