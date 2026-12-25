import { Router } from "express";
import { z } from "zod";
import { getUserSession } from "../lib/auth";
import { prisma } from "../lib/prisma";
import {
  dateStringSchema,
  profileUpdateSchema,
  timeStringSchema,
} from "../lib/validation";
import { getCancellationPolicy } from "../lib/settings";
import { hoursUntilIstSlot, minutesToTime, timeToMinutes } from "../lib/time";
import { calculateRefundAmount } from "../lib/pricing";
import { issueRazorpayRefund } from "../lib/razorpay";
import { sendCancellationEmail } from "../lib/email";
import { assertRangeAvailableTx } from "../lib/availability";

export const accountRouter = Router();

accountRouter.get("/account", async (req, res) => {
  try {
    const session = await getUserSession(req);
    if (!session?.email) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const email = session.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, phone: true, company: true, gstin: true },
    });

    const [bookings, subscriptions] = await Promise.all([
      prisma.booking.findMany({
        where: {
          OR: [{ customerEmail: email }, ...(user ? [{ userId: user.id }] : [])],
          status: { not: "EXPIRED" },
        },
        include: {
          space: true,
          invoice: true,
          review: true,
        },
        orderBy: [{ bookingDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.planSubscription.findMany({
        where: {
          OR: [{ customerEmail: email }, ...(user ? [{ userId: user.id }] : [])],
        },
        include: {
          plan: true,
          invoice: true,
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    res.json({ user, bookings, subscriptions });
  } catch (err) {
    console.error("GET /api/account error:", err);
    res.status(500).json({ error: "Failed to load account" });
  }
});

accountRouter.patch("/account", async (req, res) => {
  try {
    const session = await getUserSession(req);
    if (!session?.email) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid profile data",
      });
      return;
    }

    const updated = await prisma.user.update({
      where: { email: session.email.toLowerCase() },
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone || null,
        company: parsed.data.company || null,
      },
    });

    res.json({ user: updated });
  } catch (err) {
    console.error("PATCH /api/account error:", err);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

accountRouter.post("/bookings/:code/cancel", async (req, res) => {
  try {
    const session = await getUserSession(req);
    if (!session?.email) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { code } = req.params;
    const reason =
      typeof req.body?.reason === "string" && req.body.reason.trim()
        ? req.body.reason.trim()
        : "Cancelled by customer";

    const booking = await prisma.booking.findUnique({
      where: { bookingCode: code },
      include: { space: true },
    });

    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }

    if (booking.customerEmail.toLowerCase() !== session.email.toLowerCase()) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (booking.status === "CANCELLED") {
      res.status(400).json({ error: "Booking is already cancelled." });
      return;
    }

    const hoursUntil = hoursUntilIstSlot(booking.bookingDate, booking.startTime);
    if (hoursUntil < 0) {
      res.status(400).json({
        error: "Cannot cancel a booking that has already started.",
      });
      return;
    }

    const policy = await getCancellationPolicy();
    const { refundPaise, refundPercent, tierLabel } = calculateRefundAmount({
      totalPaidPaise:
        booking.paymentStatus === "PAID" ? booking.totalAmountPaise : 0,
      hoursUntilStart: hoursUntil,
      policy,
    });

    let razorpayRefundId: string | null = null;
    if (refundPaise > 0 && booking.razorpayPaymentId) {
      const refund = await issueRazorpayRefund({
        paymentId: booking.razorpayPaymentId,
        amountPaise: refundPaise,
        notes: { bookingCode: booking.bookingCode, reason },
      });
      razorpayRefundId = refund.id;
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: reason,
        refundAmountPaise: refundPaise,
        razorpayRefundId,
        paymentStatus:
          refundPaise === 0
            ? booking.paymentStatus
            : refundPercent === 100
            ? "REFUNDED"
            : "PARTIALLY_REFUNDED",
      },
    });

    await sendCancellationEmail({
      bookingCode: booking.bookingCode,
      customerName: booking.customerName,
      customerEmail: booking.customerEmail,
      spaceName: booking.space.name,
      bookingDate: booking.bookingDate,
      refundPaise,
      tierLabel,
    });

    res.json({
      ok: true,
      booking: updated,
      refundPaise,
      refundPercent,
      tierLabel,
    });
  } catch (err) {
    console.error("POST /api/bookings/:code/cancel error:", err);
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to cancel booking",
    });
  }
});

const rescheduleSchema = z.object({
  newDate: dateStringSchema,
  newStartTime: timeStringSchema,
});

accountRouter.post("/bookings/:code/reschedule", async (req, res) => {
  try {
    const session = await getUserSession(req);
    if (!session?.email) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { code } = req.params;
    const parsed = rescheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid date or time",
      });
      return;
    }

    const booking = await prisma.booking.findUnique({
      where: { bookingCode: code },
      include: { space: true },
    });

    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }

    if (booking.customerEmail.toLowerCase() !== session.email.toLowerCase()) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (booking.status !== "CONFIRMED") {
      res.status(400).json({
        error: "Only confirmed bookings can be rescheduled.",
      });
      return;
    }

    const policy = await getCancellationPolicy();
    const hoursUntil = hoursUntilIstSlot(booking.bookingDate, booking.startTime);
    if (hoursUntil < policy.partialHoursBefore) {
      res.status(400).json({
        error: `Rescheduling requires at least ${policy.partialHoursBefore} hours notice before the current slot.`,
      });
      return;
    }

    const durationMins =
      timeToMinutes(booking.endTime) - timeToMinutes(booking.startTime);
    const newStartMins = timeToMinutes(parsed.data.newStartTime);
    const newEndTime = minutesToTime(newStartMins + durationMins);

    const updated = await prisma.$transaction(
      async (tx) => {
        await assertRangeAvailableTx(tx, {
          space: booking.space,
          bookingDate: parsed.data.newDate,
          startTime: parsed.data.newStartTime,
          endTime: newEndTime,
          seats: booking.seats,
          excludeBookingId: booking.id,
        });

        return tx.booking.update({
          where: { id: booking.id },
          data: {
            bookingDate: parsed.data.newDate,
            startTime: parsed.data.newStartTime,
            endTime: newEndTime,
            reminderSentAt: null,
          },
        });
      },
      { isolationLevel: "Serializable" }
    );

    res.json({ ok: true, booking: updated });
  } catch (err) {
    console.error("POST /api/bookings/:code/reschedule error:", err);
    res.status(409).json({
      error:
        err instanceof Error ? err.message : "Failed to reschedule booking",
    });
  }
});
