import { MapPinOff } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4">
      <EmptyState
        icon={MapPinOff}
        title="Page not found"
        action={
          <Link href="/" className={buttonClass("primary", "lg", "w-full")}>
            Go home
          </Link>
        }
      >
        That page doesn&apos;t exist — but your car is still where you left it.
      </EmptyState>
    </main>
  );
}
