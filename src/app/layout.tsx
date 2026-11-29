import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Olimpia · Eventi",
  description: "Gestione dell'outreach eventi dell'Hotel Olimpia",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#1f3a5f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
