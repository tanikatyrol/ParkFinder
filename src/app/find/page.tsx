import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui/States";
import { FindView } from "@/components/views/FindView";

export const metadata: Metadata = { title: "Find My Car" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <FindView />
    </Suspense>
  );
}
