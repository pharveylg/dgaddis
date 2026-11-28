import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getSiteConfig } from "@/lib/db";
import { DEFAULT_SITE_CONFIG } from "@/lib/family";
import { PwaProvider } from "@/components/PwaProvider";
import { PasscodeProvider } from "@/components/PasscodeProvider";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#00251c",
};

export async function generateMetadata(): Promise<Metadata> {
  let config = DEFAULT_SITE_CONFIG;
  try {
    config = await getSiteConfig();
  } catch {
    // Fallback cleanly to DEFAULT_SITE_CONFIG during static error-page builds if DB is unreachable
  }
  return {
    title: {
      default: `${config.family.siteTitle} · Connected by roots, united by history.`,
      template: `%s · ${config.family.siteTitle}`,
    },
    description: `Connected by roots, united by history. ${config.family.siteTitle} (${config.family.origin}) — ${config.family.generationsCount} living generations, interactive family branches, household directory and reunion updates.`,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/icons/favicon-64.png", sizes: "64x64", type: "image/png" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [
        {
          url: "/icons/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
      shortcut: ["/icons/favicon-64.png"],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: config.family.siteTitle,
    },
    formatDetection: {
      telephone: false,
    },
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-background font-body-md text-body-md text-on-surface flex flex-col min-h-full antialiased selection:bg-secondary-fixed">
        <PwaProvider />
        <PasscodeProvider>{children}</PasscodeProvider>
      </body>
    </html>
  );
}
