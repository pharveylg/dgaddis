import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getSiteConfig } from "@/lib/db";
import { DEFAULT_SITE_CONFIG } from "@/lib/family";
import { PwaProvider } from "@/components/PwaProvider";
import { PasscodeProvider } from "@/components/PasscodeProvider";
import { OfflineBanner } from "@/components/OfflineBanner";
import { RouteTransitionOverlay } from "@/components/RouteTransitionOverlay";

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
  const iconBust = "?v=3";

  // This description is what people see in a shared link preview, so it must
  // describe the APP, not whichever clan happens to be loaded. Pulling the clan
  // name, origin and generation count from the live config meant a shared link
  // advertised the demo family to everyone who received it.
  const appDescription =
    "ClanRoots is a family tree app for Filipino clans. Map your lineage across generations, build out each branch, and keep photos, birthdays and reunion details in one place — then share it with the whole family.";

  return {
    title: {
      default: `${config.family.siteTitle} · Connected by roots, united by history.`,
      template: `%s · ${config.family.siteTitle}`,
    },
    description: appDescription,
    openGraph: {
      type: "website",
      siteName: config.family.siteTitle,
      title: `${config.family.siteTitle} · Connected by roots, united by history.`,
      description: appDescription,
      url: "/",
    },
    twitter: {
      card: "summary",
      title: `${config.family.siteTitle} · Connected by roots, united by history.`,
      description: appDescription,
    },
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: `/icons/favicon-64.png${iconBust}`, sizes: "64x64", type: "image/png" },
        { url: `/icons/icon-192.png${iconBust}`, sizes: "192x192", type: "image/png" },
        { url: `/icons/icon-512.png${iconBust}`, sizes: "512x512", type: "image/png" },
      ],
      apple: [
        {
          url: `/icons/apple-touch-icon.png${iconBust}`,
          sizes: "180x180",
          type: "image/png",
        },
      ],
      shortcut: [`/icons/favicon-64.png${iconBust}`],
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
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__crDeferredInstallPrompt=null;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__crDeferredInstallPrompt=e;window.dispatchEvent(new CustomEvent('cr-install-prompt-ready'));});`,
          }}
        />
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
        {/* Instant Zero-JS Launch Loading Splash when App is Tapped (fades out once hydrated) */}
        <div
          id="clanroots-launch-splash"
          aria-live="polite"
          // The inline splash script below mutates this element's `style` before
          // React hydrates, so the DOM legitimately differs from the server HTML.
          // Without this, every page logs a hydration-mismatch error.
          suppressHydrationWarning
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#00251c] text-white px-6 text-center transition-opacity duration-300"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo-128.png?v=3"
            alt="ClanRoots"
            className="w-24 h-24 rounded-3xl shadow-2xl ring-2 ring-[#D4AF37]/50"
          />
          <p className="mt-5 font-serif text-2xl font-bold tracking-tight text-[#ffddae]">
            ClanRoots
          </p>
          <p className="mt-1 text-xs italic text-[#a9cfc0]">
            Connected by roots, united by history.
          </p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-4 py-1.5 text-xs font-semibold tracking-wide text-white">
            <span className="h-2 w-2 rounded-full bg-[#D4AF37] animate-ping" />
            Loading ClanRoots…
          </div>
        </div>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(sessionStorage.getItem('cr_splash_seen')==='1'){var el=document.getElementById('clanroots-launch-splash');if(el)el.style.display='none';return;}var hide=function(){sessionStorage.setItem('cr_splash_seen','1');var el=document.getElementById('clanroots-launch-splash');if(!el)return;el.style.opacity='0';el.style.pointerEvents='none';setTimeout(function(){if(el&&el.parentNode)el.style.display='none';},320);};if(document.readyState==='complete'){setTimeout(hide,380);}else{window.addEventListener('load',function(){setTimeout(hide,380);},{once:true});setTimeout(hide,1800);}}catch(e){var el=document.getElementById('clanroots-launch-splash');if(el)el.style.display='none';}})();`,
          }}
        />
        <PwaProvider />
        <RouteTransitionOverlay />
        <PasscodeProvider>{children}</PasscodeProvider>
      </body>
    </html>
  );
}
