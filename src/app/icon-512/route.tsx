import { ImageResponse } from "next/og";
import { getSiteConfig } from "@/lib/db";
import { getMonogram } from "@/lib/family";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await getSiteConfig();
  const monogram = getMonogram(
    config.founders.patriarch.shortName,
    config.founders.matriarch.shortName
  );
  const yearLabel = `EST. ${config.family.establishedYear}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #183b31 0%, #00251c 100%)",
          borderRadius: "96px",
          border: "14px solid #D4AF37",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 196,
            fontStyle: "italic",
            fontWeight: 700,
            color: "#D4AF37",
            lineHeight: 1,
          }}
        >
          {monogram}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 24,
            fontSize: 40,
            fontWeight: 700,
            letterSpacing: "6px",
            color: "#ffddae",
          }}
        >
          {yearLabel}
        </div>
      </div>
    ),
    {
      width: 512,
      height: 512,
    }
  );
}
