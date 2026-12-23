import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { Providers } from "@/components/providers/Providers";
import { openGraph } from "@/lib/social";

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
  themeColor: "#f5f7fa",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
