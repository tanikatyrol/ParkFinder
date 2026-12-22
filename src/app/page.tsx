import type { Metadata } from "next";
import { HomeView } from "@/components/views/HomeView";
import { openGraph } from "@/lib/social";

// Home only: on every page, these would give a shared link (say, one car park) a different address.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...openGraph, url: "/" },
};

export default function Page() {
  return <HomeView />;
}
