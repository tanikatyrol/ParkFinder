import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { Providers } from "@/components/providers/Providers";
import { openGraph } from "@/lib/social";
import { textSizeScript } from "@/lib/text-size-head";
import { THEME_COLORS, themeScript } from "@/lib/theme-head";

export const metadata: Metadata = {
  title: {
    default: "ParkFinder — Remember where you parked",
    template: "%s · ParkFinder",
  },
  description:
    "Save your parking spot with photos, floor, zone, bay and GPS — then find your car in seconds.",
  applicationName: "ParkFinder",
  appleWebApp: { capable: true, title: "ParkFinder", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  // Builds the full addresses link previews need (image, canonical link).
  metadataBase: new URL("https://parkfinder-pi.vercel.app"),
  openGraph,
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  // The page background (--color-background), so the browser bar blends in.
  // lib/theme.ts keeps it right when light or dark is chosen in the app.
  themeColor: THEME_COLORS.light,
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The scripts set data-theme and data-text-size on <html> before React starts.
    // lang starts as English (the server cannot read the saved language); Providers updates it on load.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: textSizeScript }} />
      </head>
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
