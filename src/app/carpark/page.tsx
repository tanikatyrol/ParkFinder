import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ui/States";
import { CarParkView } from "@/components/views/CarParkView";

export const metadata: Metadata = { title: "Car park" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <CarParkView />
    </Suspense>
  );
}
