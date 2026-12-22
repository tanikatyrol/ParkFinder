import type { Metadata } from "next";
import { HistoryView } from "@/components/views/HistoryView";

export const metadata: Metadata = { title: "Parking history" };

export default function Page() {
  return <HistoryView />;
}
