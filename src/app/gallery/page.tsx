import React from "react";
import { getSiteConfig } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { GalleryClient } from "@/components/GalleryClient";

export const dynamic = "force-dynamic";

export default async function FamilyGalleryPage() {
  const config = await getSiteConfig();

  return (
    <SiteChrome config={config}>
      <section className="mx-auto w-full max-w-7xl px-margin lg:px-margin-desktop pt-6 pb-8">
        <GalleryClient
          initialGallery={config.gallery}
          initialTree={config.tree}
          branches={config.branches}
          surname={config.family.surname}
        />
      </section>
    </SiteChrome>
  );
}
