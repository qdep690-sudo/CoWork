import { Prisma } from "@prisma/client";
import { Router } from "express";
import { getUserSession } from "../lib/auth";
import { prisma } from "../lib/prisma";
import {
  assertRangeAvailableTx,
  SLOT_CONFLICT_MESSAGE,
  SlotConflictError,
} from "../lib/availability";
import { calculateBookingPrice, computeCouponDiscount, splitTaxFreeAmount } from "../lib/pricing";
import { getRazorpayClient, getRazorpayKeyId, verifyRazorpayPaymentSignature } from "../lib/razorpay";
import { addDaysToDateString } from "../lib/time";
import { generateCode } from "../lib/utils";
import {
  createBookingOrderSchema,
  createPlanOrderSchema,
  verifyPaymentSchema,
} from "../lib/validation";
import { checkRateLimit, getClientIp } from "../lib/rate-limit";
import { HOLD_DURATION_MINUTES } from "../lib/constants";
import { confirmBookingOrder, confirmPlanOrder } from "../lib/checkout-confirm";
import {
  generateInvoicePdfBuffer,
  type InvoiceLineItem,
} from "../lib/invoice-pdf";

export const checkoutRouter = Router();

checkoutRouter.post("/bookings/create-order", async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`book-order:${ip}`, 15, 10 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        error: "Too many booking attempts. Please wait a few minutes.",
      });
      return;
    }

    const parsed = createBookingOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid booking payload",
      });
      return;
    }

    const data = parsed.data;
    const session = await getUserSession(req);
    const sessionUserId = session?.id;

    const space = await prisma.space.findUnique({
      where: { slug: data.spaceSlug, isActive: true },
    });
    if (!space) {
      res.status(404).json({ error: "Space not found" });
      return;
    }

    if (data.seats > space.capacity) {
      res.status(400).json({
        error: `Maximum capacity for ${space.name} is ${space.capacity}.`,
      });
      return;
    }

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
        res.status(400).json({ error: "Coupon is invalid or expired." });
        return;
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
      res.status(400).json({ error: "Minimum payable amount is Rs. 1." });
      return;
    }

    const recurringGroupId = weeks > 1 ? generateCode("REC") : null;
    const holdExpiresAt = new Date(Date.now() + HOLD_DURATION_MINUTES * 60_000);

    const customerEmail =
      data.customerEmail?.trim() ||
      `${data.customerPhone}@bookings.coworkmysore.local`;

    const customerUser = await prisma.user.upsert({
      where: { email: customerEmail },
      update: {
        name: data.customerName,
        phone: data.customerPhone,
        company: data.customerCompany || undefined,
      },
      create: {
        email: customerEmail,
        name: data.customerName,
        phone: data.customerPhone,
        company: data.customerCompany || null,
      },
    });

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
              customerEmail,
              customerPhone: data.customerPhone,
              whatsappOptIn: data.whatsappOptIn,
              customerCompany: data.customerCompany || null,
              couponCode: coupon ? coupon.code : null,
              baseAmountPaise,
              gstAmountPaise,
              discountPaise:
                i === 0
                  ? perOccurrenceDiscount +
                    (price.discountPaise - perOccurrenceDiscount * weeks)
                  : perOccurrenceDiscount,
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

      res.json({
        orderId: order.id,
        amountPaise: price.totalAmountPaise,
        currency: "INR",
        keyId: getRazorpayKeyId(),
        bookingCode: primaryBooking.bookingCode,
        holdExpiresAt: holdExpiresAt.toISOString(),
        breakdown: price,
      });
    } catch (rzpErr) {
      await prisma.booking.updateMany({
        where: { id: { in: createdBookings.map((b) => b.id) } },
        data: { status: "EXPIRED" },
      });
      console.error("Razorpay order creation failed:", rzpErr);
      res.status(502).json({
        error:
          rzpErr instanceof Error
            ? rzpErr.message
            : "Payment gateway initialization failed.",
      });
    }
  } catch (err) {
    console.error("POST /api/bookings/create-order error:", err);
    if (
      err instanceof SlotConflictError ||
      (err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2034")
    ) {
      res.status(409).json({
        error: SLOT_CONFLICT_MESSAGE,
      });
      return;
    }
    res.status(409).json({
      error:
        err instanceof Error
          ? err.message
          : "Could not reserve slots. Please try again.",
    });
  }
});

checkoutRouter.post("/plans/create-order", async (req, res) => {
  try {
    const parsed = createPlanOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid plan request",
      });
      return;
    }

    const data = parsed.data;
    const session = await getUserSession(req);
    const sessionUserId = session?.id;

    const plan = await prisma.plan.findUnique({
      where: { slug: data.planSlug, isActive: true },
    });
    if (!plan) {
      res.status(404).json({ error: "Plan not found" });
      return;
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
        res.status(400).json({ error: "Coupon is invalid or expired." });
        return;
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

    const customerEmail =
      data.customerEmail?.trim() ||
      `${data.customerPhone}@bookings.coworkmysore.local`;

    const customerUser = await prisma.user.upsert({
      where: { email: customerEmail },
      update: {
        name: data.customerName,
        phone: data.customerPhone,
        company: data.customerCompany || undefined,
      },
      create: {
        email: customerEmail,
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

    res.json({
      orderId: order.id,
      amountPaise: totalAmountPaise,
      currency: "INR",
      keyId: getRazorpayKeyId(),
      subscriptionCode,
      baseAmountPaise,
      gstAmountPaise,
      discountPaise,
    });
  } catch (err) {
    console.error("POST /api/plans/create-order error:", err);
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : "Failed to initiate membership payment",
    });
  }
});

checkoutRouter.post("/payments/verify", async (req, res) => {
  try {
    const parsed = verifyPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid payment verification payload" });
      return;
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, kind } =
      parsed.data;

    const valid = verifyRazorpayPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!valid) {
      res.status(400).json({ error: "Payment signature verification failed." });
      return;
    }

    if (kind === "PLAN") {
      const confirmed = await confirmPlanOrder({
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        eventSource: "client.verify",
        rawPayload: req.body,
      });
      if (!confirmed) {
        res.status(404).json({ error: "Subscription order not found" });
        return;
      }
      res.json({
        ok: true,
        subscriptionCode: confirmed.subscription.subscriptionCode,
        invoiceNumber: confirmed.invoice?.invoiceNumber,
      });
      return;
    }

    const confirmed = await confirmBookingOrder({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      eventSource: "client.verify",
      rawPayload: req.body,
    });

    if (!confirmed) {
      res.status(404).json({ error: "Booking order not found" });
      return;
    }

    res.json({
      ok: true,
      bookingCode: confirmed.bookings[0].bookingCode,
      invoiceNumber: confirmed.invoice?.invoiceNumber,
    });
  } catch (err) {
    console.error("POST /api/payments/verify error:", err);
    res.status(500).json({ error: "Payment verification failed" });
  }
});

checkoutRouter.get("/invoices/:invoiceNumber/pdf", async (req, res) => {
  try {
    const { invoiceNumber } = req.params;
    const invoice = await prisma.invoice.findUnique({
      where: { invoiceNumber },
      include: {
        booking: { select: { bookingCode: true } },
        subscription: { select: { subscriptionCode: true } },
      },
    });

    if (!invoice) {
      res.status(404).json({ error: "Invoice not found" });
      return;
    }

    const lineItems =
      (invoice.lineItemsJson as unknown as InvoiceLineItem[]) || [];
    const referenceCode =
      invoice.booking?.bookingCode ||
      invoice.subscription?.subscriptionCode ||
      invoice.invoiceNumber;

    const pdfBytes = generateInvoicePdfBuffer({
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: invoice.issuedAt,
      customerName: invoice.customerName,
      customerEmail: invoice.customerEmail,
      customerPhone: invoice.customerPhone,
      customerCompany: invoice.customerCompany,
      lineItems,
      totalPaise: invoice.totalPaise,
      referenceCode,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${invoice.invoiceNumber}.pdf"`
    );
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.status(200).send(Buffer.from(pdfBytes));
  } catch (err) {
    console.error("GET /api/invoices/:invoiceNumber/pdf error:", err);
    res.status(500).json({ error: "Failed to generate PDF invoice" });
  }
});
