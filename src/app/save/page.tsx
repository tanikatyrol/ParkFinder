import type { Metadata } from "next";
import { SaveView } from "@/components/views/SaveView";

export const metadata: Metadata = { title: "Save My Parking" };

export default function Page() {
  return <SaveView />;
}
