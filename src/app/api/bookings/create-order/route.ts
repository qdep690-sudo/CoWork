import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertRangeAvailableTx } from "@/lib/availability";
import { calculateBookingPrice, splitTaxFreeAmount } from "@/lib/pricing";
import { getRazorpayClient } from "@/lib/razorpay";
import { addDaysToDateString } from "@/lib/time";
import { generateCode } from "@/lib/utils";
import { createBookingOrderSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { HOLD_DURATION_MINUTES } from "@/lib/constants";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`book-order:${ip}`, 15, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many booking attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = createBookingOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid booking payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const session = await getServerSession(authOptions);
    const sessionUserId = (session?.user as { id?: string } | undefined)?.id;

    const space = await prisma.space.findUnique({
      where: { slug: data.spaceSlug, isActive: true },
    });
    if (!space) {
      return NextResponse.json({ error: "Space not found" }, { status: 404 });
    }
    if (space.type !== "MEETING_ROOM") {
      return NextResponse.json(
        { error: "Coworking memberships are registered on the Coworking page." },
        { status: 400 }
      );
    }

    if (data.seats > space.capacity) {
      return NextResponse.json(
        { error: `Maximum capacity for ${space.name} is ${space.capacity}.` },
        { status: 400 }
      );
    }

    // Load addons from DB so prices are NEVER trusted from client
    const addonSlugs = data.addons.map((a) => a.slug);
    const dbAddons = addonSlugs.length
      ? await prisma.addon.findMany({
          where: { slug: { in: addonSlugs }, isActive: true },
        })
      : [];

    const selectedAddons = data.addons
      .map((reqAddon) => {
        const dbAddon = dbAddons.find((a) => a.slug === reqAddon.slug);
        if (!dbAddon) return null;
        return {
          slug: dbAddon.slug,
          name: dbAddon.name,
          pricePaise: dbAddon.pricePaise,
          qty: reqAddon.qty,
        };
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);

    // Load coupon if provided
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

    const weeks = data.isRecurring ? Math.max(1, data.recurringWeeks) : 1;
    const dates = Array.from({ length: weeks }, (_, idx) =>
      addDaysToDateString(data.bookingDate, idx * 7)
    );

    const price = calculateBookingPrice({
      space: {
        type: space.type,
        hourlyRatePaise: space.hourlyRatePaise,
        halfDayRatePaise: space.halfDayRatePaise,
        fullDayRatePaise: space.fullDayRatePaise,
        peakMultiplier: space.peakMultiplier,
        peakStartHour: space.peakStartHour,
        peakEndHour: space.peakEndHour,
      },
      startTime: data.startTime,
      endTime: data.endTime,
      durationType: data.durationType,
      seats: data.seats,
      addons: selectedAddons,
      coupon,
      occurrences: weeks,
    });

    if (price.totalAmountPaise < 100) {
      return NextResponse.json(
        { error: "Minimum payable amount is Rs. 1." },
        { status: 400 }
      );
    }

    const recurringGroupId = weeks > 1 ? generateCode("REC") : null;
    const holdExpiresAt = new Date(Date.now() + HOLD_DURATION_MINUTES * 60_000);

    // Link or create customer user record by email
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

    // Divide total across recurring rows cleanly so sum === price.totalAmountPaise
    const perOccurrenceTotal = Math.floor(price.totalAmountPaise / weeks);
    const remainderPaise = price.totalAmountPaise - perOccurrenceTotal * weeks;
    const perOccurrenceDiscount = Math.floor(price.discountPaise / weeks);

    const createdBookings = await prisma.$transaction(
      async (tx) => {
        for (const dt of dates) {
          await assertRangeAvailableTx(tx, {
            space,
            bookingDate: dt,
            startTime: data.startTime,
            endTime: data.endTime,
            seats: data.seats,
          });
        }

        const records = [];
        for (let i = 0; i < dates.length; i++) {
          const rowTotal = perOccurrenceTotal + (i === 0 ? remainderPaise : 0);
          const { baseAmountPaise, gstAmountPaise } = splitTaxFreeAmount(rowTotal);
          const booking = await tx.booking.create({
            data: {
              bookingCode: generateCode("CWM"),
              userId: sessionUserId || customerUser.id,
              spaceId: space.id,
              bookingDate: dates[i],
              startTime: data.startTime,
              endTime: data.endTime,
              durationType: data.durationType,
              seats: data.seats,
              isRecurring: weeks > 1,
              recurringGroupId,
              addonsJson: selectedAddons,
              customerName: data.customerName,
              customerEmail: data.customerEmail,
              customerPhone: data.customerPhone,
              whatsappOptIn: data.whatsappOptIn,
              customerCompany: data.customerCompany || null,
              couponCode: coupon ? coupon.code : null,
              baseAmountPaise,
              gstAmountPaise,
              discountPaise: i === 0 ? perOccurrenceDiscount + (price.discountPaise - perOccurrenceDiscount * weeks) : perOccurrenceDiscount,
              totalAmountPaise: rowTotal,
              status: "HOLD",
              holdExpiresAt,
              paymentStatus: "PENDING",
              source: "ONLINE",
              notes: data.notes || null,
            },
          });
          records.push(booking);
        }
        return records;
      },
      { isolationLevel: "Serializable" }
    );

    const primaryBooking = createdBookings[0];

    try {
      const rzp = getRazorpayClient();
      const order = await rzp.orders.create({
        amount: price.totalAmountPaise,
        currency: "INR",
        receipt: primaryBooking.bookingCode,
        notes: {
          kind: "BOOKING",
          bookingCode: primaryBooking.bookingCode,
          spaceSlug: space.slug,
          occurrences: String(weeks),
        },
      });

      await prisma.booking.updateMany({
        where: { id: { in: createdBookings.map((b) => b.id) } },
        data: { razorpayOrderId: order.id },
      });

      return NextResponse.json({
        orderId: order.id,
        amountPaise: price.totalAmountPaise,
        currency: "INR",
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        bookingCode: primaryBooking.bookingCode,
        holdExpiresAt: holdExpiresAt.toISOString(),
        breakdown: price,
      });
    } catch (rzpErr) {
      // Release hold if Razorpay order creation fails
      await prisma.booking.updateMany({
        where: { id: { in: createdBookings.map((b) => b.id) } },
        data: { status: "EXPIRED" },
      });
      console.error("Razorpay order creation failed:", rzpErr);
      return NextResponse.json(
        {
          error:
            rzpErr instanceof Error
              ? rzpErr.message
              : "Payment gateway initialization failed.",
        },
        { status: 502 }
      );
    }
  } catch (err) {
    console.error("POST /api/bookings/create-order error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not reserve slots. Please try again.",
      },
      { status: 409 }
    );
  }
}
