import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { computeCouponDiscount } from "@/lib/pricing";

const schema = z.object({
  code: z.string().trim().min(1).toUpperCase(),
  grossTotalPaise: z.number().int().min(0),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid coupon request" },
        { status: 400 }
      );
    }

    const coupon = await prisma.coupon.findUnique({
      where: { code: parsed.data.code },
    });

    if (!coupon || !coupon.isActive) {
      return NextResponse.json(
        { error: "Coupon code is invalid or inactive." },
        { status: 404 }
      );
    }

    const now = new Date();
    if (coupon.validFrom && coupon.validFrom > now) {
      return NextResponse.json(
        { error: "This coupon is not active yet." },
        { status: 400 }
      );
    }
    if (coupon.validUntil && coupon.validUntil < now) {
      return NextResponse.json(
        { error: "This coupon has expired." },
        { status: 400 }
      );
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      return NextResponse.json(
        { error: "Coupon usage limit reached." },
        { status: 400 }
      );
    }
    if (parsed.data.grossTotalPaise < coupon.minOrderPaise) {
      return NextResponse.json(
        {
          error: `Minimum order of Rs. ${Math.round(
            coupon.minOrderPaise / 100
          )} required for this coupon.`,
        },
        { status: 400 }
      );
    }

    const discountPaise = computeCouponDiscount(
      parsed.data.grossTotalPaise,
      coupon
    );

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      description: coupon.description,
      discountPaise,
    });
  } catch (err) {
    console.error("POST /api/coupons/validate error:", err);
    return NextResponse.json(
      { error: "Failed to validate coupon" },
      { status: 500 }
    );
  }
}
