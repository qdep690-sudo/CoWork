import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

const updateSettingSchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
});

export async function GET() {
  try {
    await requireAdminSession();
    const [settings, reviews] = await Promise.all([
      prisma.siteSetting.findMany(),
      prisma.review.findMany({ orderBy: { createdAt: "desc" } }),
    ]);

    const map: Record<string, unknown> = {};
    for (const s of settings) {
      map[s.key] = s.value;
    }

    return NextResponse.json({ settings: map, reviews });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  try {
    await requireAdminSession();
    const body = await req.json();

    if (body.reviewId !== undefined) {
      const updatedReview = await prisma.review.update({
        where: { id: String(body.reviewId) },
        data: { isPublished: Boolean(body.isPublished) },
      });
      return NextResponse.json({ review: updatedReview });
    }

    const parsed = updateSettingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid setting" }, { status: 400 });
    }

    const updated = await prisma.siteSetting.upsert({
      where: { key: parsed.data.key },
      update: { value: parsed.data.value as object },
      create: { key: parsed.data.key, value: parsed.data.value as object },
    });

    return NextResponse.json({ setting: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to save setting" },
      { status: 500 }
    );
  }
}
