import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json(
    { error: "Utkast skrives i Knowledge. Bruk Nytt utkast." },
    { status: 410 }
  );
}
