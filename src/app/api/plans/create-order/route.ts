import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { computeCouponDiscount, splitTaxFreeAmount } from "@/lib/pricing";
import { getRazorpayClient } from "@/lib/razorpay";
import { addDaysToDateString } from "@/lib/time";
import { generateCode } from "@/lib/utils";
import { createPlanOrderSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createPlanOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid plan request" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const session = await getServerSession(authOptions);
    const sessionUserId = (session?.user as { id?: string } | undefined)?.id;

    const plan = await prisma.plan.findUnique({
      where: { slug: data.planSlug, isActive: true },
    });
    if (!plan) {
      return NextResponse.json({ error: "Plan not found" }, { status: 404 });
    }

    let coupon = null;
    if (data.couponCode) {
      coupon = await prisma.coupon.findUnique({
        where: { code: data.couponCode },
      });
      const now = new Date();
      if (
        !coupon ||
        !coupon.isActive ||
        (coupon.validFrom && coupon.validFrom > now) ||
        (coupon.validUntil && coupon.validUntil < now) ||
        (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit)
      ) {
        return NextResponse.json(
          { error: "Coupon is invalid or expired." },
          { status: 400 }
        );
      }
    }

    const discountPaise = computeCouponDiscount(plan.pricePaise, coupon);
    const totalAmountPaise = Math.max(100, plan.pricePaise - discountPaise);
    const { baseAmountPaise, gstAmountPaise } =
      splitTaxFreeAmount(totalAmountPaise);
    const endDate = addDaysToDateString(
      data.startDate,
      Math.max(1, plan.durationDays) - 1
    );

    const customerUser = await prisma.user.upsert({
      where: { email: data.customerEmail },
      update: {
        name: data.customerName,
        phone: data.customerPhone,
        company: data.customerCompany || undefined,
      },
      create: {
        email: data.customerEmail,
        name: data.customerName,
        phone: data.customerPhone,
        company: data.customerCompany || null,
      },
    });

    const subscriptionCode = generateCode("PLN");
    const sub = await prisma.planSubscription.create({
      data: {
        subscriptionCode,
        userId: sessionUserId || customerUser.id,
        planId: plan.id,
        startDate: data.startDate,
        endDate,
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerPhone: data.customerPhone,
        customerCompany: data.customerCompany || null,
        couponCode: coupon ? coupon.code : null,
        baseAmountPaise,
        gstAmountPaise,
        discountPaise,
        totalAmountPaise,
        status: "PENDING",
        paymentStatus: "PENDING",
      },
    });

    const rzp = getRazorpayClient();
    const order = await rzp.orders.create({
      amount: totalAmountPaise,
      currency: "INR",
      receipt: subscriptionCode,
      notes: {
        kind: "PLAN",
        subscriptionCode,
        planSlug: plan.slug,
      },
    });

    await prisma.planSubscription.update({
      where: { id: sub.id },
      data: { razorpayOrderId: order.id },
    });

    return NextResponse.json({
      orderId: order.id,
      amountPaise: totalAmountPaise,
      currency: "INR",
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      subscriptionCode,
      baseAmountPaise,
      gstAmountPaise,
      discountPaise,
    });
  } catch (err) {
    console.error("POST /api/plans/create-order error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to initiate membership payment",
      },
      { status: 500 }
    );
  }
}
