import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terminal Kiosk",
  manifest: "/kiosk/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Presenxa Kiosk",
  },
};

export default function KioskLayout({ children }: { children: React.ReactNode }) {
  return children;
}
