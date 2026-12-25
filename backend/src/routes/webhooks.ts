import type { Request, Response } from "express";
import { verifyRazorpayWebhookSignature } from "../lib/razorpay";
import { confirmBookingOrder, confirmPlanOrder } from "../lib/checkout-confirm";
import { prisma } from "../lib/prisma";
import { sendBookingRefundCompletedEmailOnce } from "../lib/booking-emails";
import { sendBookingWhatsAppNotificationOnce } from "../lib/booking-whatsapp";
import { sendBookingReminderEmail } from "../lib/email";
import {
  addDaysToDateString,
  getIstTodayString,
  hoursUntilIstSlot,
} from "../lib/time";

export async function handleRazorpayWebhook(req: Request, res: Response) {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString("utf8")
      : typeof req.body === "string"
      ? req.body
      : JSON.stringify(req.body || {});
    const signatureHeader = req.headers["x-razorpay-signature"];
    const signature =
      typeof signatureHeader === "string" ? signatureHeader : null;

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: "Invalid webhook signature" });
      return;
    }

    const payload = JSON.parse(rawBody);
    const event = String(payload.event || "");

    if (event === "payment.captured") {
      const paymentEntity = payload.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id as string | undefined;
      const paymentId = paymentEntity?.id as string | undefined;

      if (orderId && paymentId) {
        const bookingRes = await confirmBookingOrder({
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          eventSource: "webhook.payment.captured",
          rawPayload: payload,
        });

        if (!bookingRes) {
          await confirmPlanOrder({
            razorpayOrderId: orderId,
            razorpayPaymentId: paymentId,
            eventSource: "webhook.payment.captured",
            rawPayload: payload,
          });
        }
      }
    } else if (event === "payment.failed") {
      const paymentEntity = payload.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id as string | undefined;
      if (orderId) {
        await prisma.booking.updateMany({
          where: { razorpayOrderId: orderId, paymentStatus: "PENDING" },
          data: { paymentStatus: "FAILED", status: "EXPIRED" },
        });
        await prisma.planSubscription.updateMany({
          where: { razorpayOrderId: orderId, paymentStatus: "PENDING" },
          data: { paymentStatus: "FAILED", status: "CANCELLED" },
        });
        await prisma.paymentLog.create({
          data: {
            razorpayOrderId: orderId,
            razorpayPaymentId: paymentEntity?.id || null,
            event: "webhook.payment.failed",
            amountPaise: Number(paymentEntity?.amount || 0),
            status: "FAILED",
            rawPayload: payload,
          },
        });
      }
    } else if (event === "refund.processed") {
      const refundEntity = payload.payload?.refund?.entity;
      const refundId = refundEntity?.id as string | undefined;
      const paymentId = refundEntity?.payment_id as string | undefined;
      if (refundId && paymentId) {
        const amountPaise = Number(refundEntity?.amount || 0);
        const booking = await prisma.booking.findFirst({
          where: { razorpayPaymentId: paymentId },
          include: { space: true },
          orderBy: { bookingDate: "asc" },
        });
        if (booking) {
          await sendBookingRefundCompletedEmailOnce({
            refundId,
            paymentId,
            bookingId: booking.id,
            bookingCode: booking.bookingCode,
            customerName: booking.customerName,
            customerEmail: booking.customerEmail,
            spaceName: booking.space.name,
            refundAmountPaise: amountPaise,
          });
          await sendBookingWhatsAppNotificationOnce(
            "REFUND_COMPLETED",
            {
              bookingId: booking.id,
              bookingCode: booking.bookingCode,
              customerName: booking.customerName,
              customerPhone: booking.customerPhone,
              whatsappOptIn: booking.whatsappOptIn,
              spaceName: booking.space.name,
              bookingDate: booking.bookingDate,
              startTime: booking.startTime,
              endTime: booking.endTime,
              totalAmountPaise: booking.totalAmountPaise,
            },
            { amountPaise, refundId }
          );
        } else {
          await prisma.paymentLog.createMany({
            data: [
              {
                razorpayRefundId: refundId,
                razorpayPaymentId: paymentId,
                event: "webhook.refund.processed",
                amountPaise,
                status: "REFUNDED",
                rawPayload: payload,
              },
            ],
            skipDuplicates: true,
          });
        }
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    res.status(500).json({ error: "Webhook error" });
  }
}

export async function runBookingReminders(): Promise<number> {
  const today = getIstTodayString();
  const tomorrow = addDaysToDateString(today, 1);

  const bookings = await prisma.booking.findMany({
    where: {
      status: "CONFIRMED",
      reminderSentAt: null,
      bookingDate: { in: [today, tomorrow] },
    },
    include: { space: true },
  });

  let sentCount = 0;
  for (const b of bookings) {
    const hrs = hoursUntilIstSlot(b.bookingDate, b.startTime);
    if (hrs > 0 && hrs <= 24) {
      await sendBookingReminderEmail({
        bookingCode: b.bookingCode,
        customerName: b.customerName,
        customerEmail: b.customerEmail,
        spaceName: b.space.name,
        bookingDate: b.bookingDate,
        startTime: b.startTime,
        endTime: b.endTime,
      });
      await prisma.booking.update({
        where: { id: b.id },
        data: { reminderSentAt: new Date() },
      });
      sentCount += 1;
    }
  }
  return sentCount;
}

export async function handleRemindersCron(req: Request, res: Response) {
  try {
    const authHeader = req.headers.authorization;
    const secret = process.env.CRON_SECRET;
    if (secret && authHeader !== `Bearer ${secret}`) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const remindersSent = await runBookingReminders();
    res.json({ ok: true, remindersSent });
  } catch (err) {
    console.error("GET /api/cron/reminders error:", err);
    res.status(500).json({ error: "Failed to run reminders" });
  }
}
