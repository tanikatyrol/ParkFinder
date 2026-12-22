import type { MetadataRoute } from "next";

/** Makes ParkFinder installable ("Add to Home Screen"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "ParkFinder",
    short_name: "ParkFinder",
    description: "Find a car park, then remember where you parked: photos, floor, zone, bay and GPS.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f2f4f8",
    theme_color: "#f2f4f8",
    categories: ["navigation", "utilities", "travel"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Find My Car", url: "/find", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Save My Parking", url: "/save", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Find a car park", url: "/parking", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
