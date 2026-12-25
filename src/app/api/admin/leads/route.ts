import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

const updateLeadSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["NEW", "CONTACTED", "SCHEDULED", "CONVERTED", "CLOSED"]),
  notes: z.string().max(1000).optional(),
});

export async function GET() {
  try {
    await requireAdminSession();
    const [leads, customers] = await Promise.all([
      prisma.tourRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      prisma.user.findMany({
        include: {
          _count: { select: { bookings: true, subscriptions: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    ]);

    return NextResponse.json({ leads, customers });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to load leads & customers" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdminSession();
    const body = await req.json();
    const parsed = updateLeadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid lead update" }, { status: 400 });
    }

    const updated = await prisma.tourRequest.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
    });
    return NextResponse.json({ lead: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to update lead" },
      { status: 500 }
    );
  }
}
