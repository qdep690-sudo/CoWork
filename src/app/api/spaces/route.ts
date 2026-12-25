import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [spaces, addons, plans] = await Promise.all([
      prisma.space.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.addon.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.plan.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    return NextResponse.json({ spaces, addons, plans });
  } catch (err) {
    console.error("GET /api/spaces error:", err);
    return NextResponse.json(
      { error: "Failed to load spaces" },
      { status: 500 }
    );
  }
}
