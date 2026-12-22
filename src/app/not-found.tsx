import { CircleParkingOff } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
      <CircleParkingOff aria-hidden className="mb-4 size-14 text-accent" />
      <h1 className="text-2xl font-bold tracking-tight text-navy-900">Page not found</h1>
      <p className="mt-2 text-muted">There&apos;s nothing at this address.</p>
      <Link href="/" className={buttonClass("primary", "lg", "mt-6 w-full")}>
        Go to Home
      </Link>
    </main>
  );
}
