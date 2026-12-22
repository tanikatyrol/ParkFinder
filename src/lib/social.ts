import type { Metadata } from "next";

// Link preview settings. A page's own `openGraph` replaces the layout's, so it spreads these in.
export const openGraph = {
  type: "website",
  siteName: "ParkFinder",
  locale: "en_US",
  images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "ParkFinder: remember where you parked" }],
} satisfies Metadata["openGraph"];
