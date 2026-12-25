import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

const couponSchema = z.object({
  code: z.string().trim().min(2).max(24).toUpperCase(),
  description: z.string().min(2).max(200),
  discountType: z.enum(["PERCENT", "FLAT"]),
  discountValue: z.number().int().min(1),
  minOrderPaise: z.number().int().min(0).default(0),
  maxDiscountPaise: z.number().int().min(0).nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  validUntil: z.string().nullable().optional(),
});

export async function GET() {
  try {
    await requireAdminSession();
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ coupons });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to load coupons" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await requireAdminSession();
    const body = await req.json();
    const parsed = couponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid coupon" },
        { status: 400 }
      );
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: parsed.data.code,
        description: parsed.data.description,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        minOrderPaise: parsed.data.minOrderPaise,
        maxDiscountPaise: parsed.data.maxDiscountPaise ?? null,
        usageLimit: parsed.data.usageLimit ?? null,
        validUntil: parsed.data.validUntil
          ? new Date(parsed.data.validUntil)
          : null,
        isActive: true,
      },
    });
    return NextResponse.json({ coupon });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to create coupon (code may already exist)" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdminSession();
    const body = await req.json();
    const id = String(body.id || "");
    const isActive = Boolean(body.isActive);
    const updated = await prisma.coupon.update({
      where: { id },
      data: { isActive },
    });
    return NextResponse.json({ coupon: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to update coupon" },
      { status: 500 }
    );
  }
}
