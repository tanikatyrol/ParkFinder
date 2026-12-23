import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui/States";
import { VehicleView } from "@/components/views/VehicleView";

export const metadata: Metadata = { title: "Vehicle" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <VehicleView />
    </Suspense>
  );
}
