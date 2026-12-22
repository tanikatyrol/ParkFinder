import type { Metadata } from "next";
import { FindView } from "@/components/views/FindView";

export const metadata: Metadata = { title: "Find My Car" };

export default function Page() {
  return <FindView />;
}
