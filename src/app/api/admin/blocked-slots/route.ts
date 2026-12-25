import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

const createBlockedSchema = z.object({
  spaceId: z.string().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).default("09:00"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).default("21:00"),
  isFullDay: z.boolean().default(false),
  reason: z.string().min(2).max(200),
});

export async function GET() {
  try {
    await requireAdminSession();
    const blockedSlots = await prisma.blockedSlot.findMany({
      include: { space: { select: { name: true, slug: true } } },
      orderBy: [{ date: "desc" }, { startTime: "asc" }],
    });
    return NextResponse.json({ blockedSlots });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to load blocked slots" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await requireAdminSession();
    const body = await req.json();
    const parsed = createBlockedSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid blocked slot" },
        { status: 400 }
      );
    }

    const slot = await prisma.blockedSlot.create({
      data: {
        spaceId: parsed.data.spaceId || null,
        date: parsed.data.date,
        startTime: parsed.data.isFullDay ? "09:00" : parsed.data.startTime,
        endTime: parsed.data.isFullDay ? "21:00" : parsed.data.endTime,
        isFullDay: parsed.data.isFullDay,
        reason: parsed.data.reason,
      },
      include: { space: { select: { name: true, slug: true } } },
    });
    return NextResponse.json({ blockedSlot: slot });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to create blocked slot" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    await requireAdminSession();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    await prisma.blockedSlot.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to delete blocked slot" },
      { status: 500 }
    );
  }
}
