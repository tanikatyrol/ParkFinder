import type { Metadata } from "next";
import { Suspense } from "react";
import { EditView } from "@/components/views/EditView";
import { Spinner } from "@/components/ui/States";

export const metadata: Metadata = { title: "Edit parking" };

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <EditView />
    </Suspense>
  );
}
