import type { Metadata } from "next";
import { ParkingView } from "@/components/views/ParkingView";

export const metadata: Metadata = { title: "Car parks" };

export default function Page() {
  return <ParkingView />;
}
