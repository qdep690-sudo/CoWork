import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

const updateSpaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).optional(),
  tagline: z.string().min(2).optional(),
  description: z.string().min(5).optional(),
  capacity: z.number().int().min(1).max(100).optional(),
  hourlyRatePaise: z.number().int().min(0).optional(),
  halfDayRatePaise: z.number().int().min(0).optional(),
  fullDayRatePaise: z.number().int().min(0).optional(),
  peakMultiplier: z.number().min(1).max(3).optional(),
  peakStartHour: z.number().int().min(0).max(23).optional(),
  peakEndHour: z.number().int().min(1).max(24).optional(),
  openHour: z.number().int().min(0).max(23).optional(),
  closeHour: z.number().int().min(1).max(24).optional(),
  amenities: z.array(z.string()).optional(),
  rules: z.array(z.string()).optional(),
  images: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireAdminSession();
    const spaces = await prisma.space.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json({ spaces });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load spaces" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdminSession();
    const body = await req.json();
    const parsed = updateSpaceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid space payload" },
        { status: 400 }
      );
    }

    const { id, ...rest } = parsed.data;
    const updated = await prisma.space.update({
      where: { id },
      data: rest,
    });
    return NextResponse.json({ space: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to update space" }, { status: 500 });
  }
}
