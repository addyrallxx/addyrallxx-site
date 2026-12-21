// Shared document shell, self-hosted fonts, and loading behavior for all routes.
import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Sans } from "next/font/google";
import SmoothScroll from "@/components/smooth-scroll";
import { PuckCursor } from "@/components/ui/puck-cursor";
import { DeferredSky } from "@/components/room/deferred-sky";
import { Intro } from "@/components/intro/intro";
import { Chrome } from "@/components/chrome/chrome";
import { PageTransition } from "@/components/page-transition";
import { SectionImagePreload } from "@/components/ui/section-reveal-preload";
import { SITE, CHROME } from "@/lib/content";
import "./globals.css";

const archivo = Archivo({ variable: "--font-display", axes: ["wdth"], subsets: ["latin"], display: "swap", adjustFontFallback: true });
const instrument = Instrument_Sans({ variable: "--font-body", weight: "variable", subsets: ["latin"], display: "swap", adjustFontFallback: true });

export const metadata: Metadata = {
  metadataBase: new URL("https://addyrallxx-site.vercel.app"),
  title: { default: SITE.name, template: `%s | ${SITE.name}` },
  description: SITE.description,
  openGraph: { title: SITE.name, description: SITE.description, type: "website", locale: "en_CA" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content", themeColor: "#242329" };

/** Renders the shared chrome and initializes near-viewport loading. */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${archivo.variable} ${instrument.variable} antialiased`}>
        <a href="#main" className="skip-link">{CHROME.skip}</a>
        <SmoothScroll />
        <DeferredSky />
        <PuckCursor />
        <Intro />
        <SectionImagePreload />
        <PageTransition><Chrome />{children}</PageTransition>
      </body>
    </html>
  );
}
