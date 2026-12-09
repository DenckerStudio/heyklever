import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json(
    { error: "Publisering skjer fra utkastet i Knowledge." },
    { status: 410 }
  );
}
