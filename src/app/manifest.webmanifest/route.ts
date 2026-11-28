import { NextResponse } from "next/server";
import { getSiteConfig } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await getSiteConfig();
  const { family } = config;

  const manifest = {
    id: "/",
    name: `${family.siteTitle} · The ${family.surname} Lineage`,
    short_name: family.siteTitle,
    description: `Connected by roots, united by history. ${family.siteTitle} (${family.origin}) — ${family.generationsCount} living generations, interactive family tree, household directory and reunion updates.`,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#fcf9f5",
    theme_color: "#00251c",
    categories: ["lifestyle", "social", "reference"],
    icons: [
      {
        src: "/icons/icon-192.png?v=3",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192.png?v=3",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512.png?v=3",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png?v=3",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Family Branches & Tree",
        short_name: "Branches",
        url: "/",
      },
      {
        name: "Household Directory",
        short_name: "Records",
        url: "/family",
      },
      {
        name: "Clan Reunion",
        short_name: "Reunion",
        url: "/reunion",
      },
      {
        name: "Register Household",
        short_name: "Register",
        url: "/register",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
