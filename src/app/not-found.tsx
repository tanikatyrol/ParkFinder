import Link from "next/link";
import { Parky } from "@/components/brand/Parky";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
      <Parky mood="confused" className="mb-4 h-40 w-44" />
      <h1 className="text-2xl font-extrabold tracking-tight">Page not found</h1>
      <p className="mt-2 text-text-secondary">There&apos;s nothing at this address.</p>
      <Link href="/" className={buttonClass("primary", "lg", "mt-6 w-full")}>
        Go to Home
      </Link>
    </main>
  );
}
