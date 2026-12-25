import { NextResponse } from "next/server";
import { verifyPaymentSchema } from "@/lib/validation";
import { verifyRazorpayPaymentSignature } from "@/lib/razorpay";
import { confirmBookingOrder, confirmPlanOrder } from "@/lib/checkout-confirm";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = verifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payment verification payload" },
        { status: 400 }
      );
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, kind } =
      parsed.data;

    const valid = verifyRazorpayPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!valid) {
      return NextResponse.json(
        { error: "Payment signature verification failed." },
        { status: 400 }
      );
    }

    if (kind === "PLAN") {
      const confirmed = await confirmPlanOrder({
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        eventSource: "client.verify",
        rawPayload: body,
      });
      if (!confirmed) {
        return NextResponse.json(
          { error: "Subscription order not found" },
          { status: 404 }
        );
      }
      return NextResponse.json({
        ok: true,
        subscriptionCode: confirmed.subscription.subscriptionCode,
        invoiceNumber: confirmed.invoice?.invoiceNumber,
      });
    }

    const confirmed = await confirmBookingOrder({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      eventSource: "client.verify",
      rawPayload: body,
    });

    if (!confirmed) {
      return NextResponse.json(
        { error: "Booking order not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      bookingCode: confirmed.bookings[0].bookingCode,
      invoiceNumber: confirmed.invoice?.invoiceNumber,
    });
  } catch (err) {
    console.error("POST /api/payments/verify error:", err);
    return NextResponse.json(
      { error: "Payment verification failed" },
      { status: 500 }
    );
  }
}
