import type { Metadata } from "next";
import { ResetPasswordView } from "@/components/views/ResetPasswordView";

export const metadata: Metadata = { title: "New password" };

export default function Page() {
  return <ResetPasswordView />;
}
