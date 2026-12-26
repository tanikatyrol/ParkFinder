"use client";

import Link from "next/link";
import { Parky } from "@/components/brand/Parky";
import { buttonClass } from "@/components/ui/Button";
import { useT } from "@/lib/i18n/store";

export default function NotFound() {
  const t = useT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
      <Parky mood="confused" className="mb-4 h-40 w-44" />
      <h1 className="text-2xl font-extrabold tracking-tight">{t("states.notFound")}</h1>
      <p className="mt-2 text-text-secondary">{t("states.notFoundBody")}</p>
      <Link href="/" className={buttonClass("primary", "lg", "mt-6 w-full")}>
        {t("states.goHome")}
      </Link>
    </main>
  );
}
