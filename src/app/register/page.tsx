import React from "react";
import { getSiteConfig } from "@/lib/db";
import { formatFamilyName } from "@/lib/family";
import { SiteChrome } from "@/components/SiteChrome";
import { RegisterFormClient } from "@/components/RegisterFormClient";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const [config, params] = await Promise.all([getSiteConfig(), searchParams]);

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-3xl text-center mb-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-gold-700">
            Household Registration · No Payment Collected
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold text-ink-900">
            Join the {formatFamilyName(config.family.surname)} Register
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-ink-600">
            Add your household to the directory so every branch can stay in
            touch and receive confirmed reunion plans as soon as they are ready.
          </p>
          <p className="mt-2 text-xs text-ink-600">
            New to ClanRoots?{" "}
            <a href="/how-it-works" className="font-semibold text-gold-700 underline">
              See how it works
            </a>
            {" · "}
            <a href="/" className="font-semibold text-gold-700 underline">
              ClanRoots home
            </a>
          </p>
        </div>

        <RegisterFormClient config={config} initialBranch={params.branch} />
      </div>
    </SiteChrome>
  );
}
