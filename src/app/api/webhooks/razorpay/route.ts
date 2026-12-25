import { NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";
import { confirmBookingOrder, confirmPlanOrder } from "@/lib/checkout-confirm";
import { prisma } from "@/lib/prisma";
import { sendBookingRefundCompletedEmailOnce } from "@/lib/booking-emails";
import { sendBookingWhatsAppNotificationOnce } from "@/lib/booking-whatsapp";

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 401 }
      );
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

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    return NextResponse.json({ error: "Webhook error" }, { status: 500 });
  }
}
