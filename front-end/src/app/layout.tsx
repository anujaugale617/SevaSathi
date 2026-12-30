import type { Metadata, Viewport } from "next";
import { LanguageProvider } from "@/lib/LanguageContext";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ChatWidget } from "@/components/ChatWidget";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEVA SATHI — Your Benefits. Your Documents. Your Next Step.",
  description:
    "Plain-language government benefits discovery for Indian citizens in English, Hindi and Marathi.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#14534B",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-[#F9F8F4] text-[#121826] antialiased">
        <LanguageProvider>
          <SiteHeader />
          <main id="main" className="flex-1">{children}</main>
          <SiteFooter />
          <ChatWidget />
        </LanguageProvider>
      </body>
    </html>
  );
}
