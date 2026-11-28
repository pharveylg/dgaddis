import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await checkDatabaseHealth();
  return NextResponse.json(status, { status: status.ok ? 200 : 503 });
}
