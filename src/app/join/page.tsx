import type { Metadata } from "next";
import { JoinView } from "@/components/views/JoinView";

export const metadata: Metadata = {
  title: "Join a shared car",
  // Invite links shouldn't turn up in search results.
  robots: { index: false },
};

export default function Page() {
  return <JoinView />;
}
