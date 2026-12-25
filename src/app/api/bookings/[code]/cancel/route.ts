import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCancellationPolicy } from "@/lib/settings";
import { hoursUntilIstSlot } from "@/lib/time";
import { calculateRefundAmount } from "@/lib/pricing";
import { issueRazorpayRefund } from "@/lib/razorpay";
import { sendCancellationEmail } from "@/lib/email";

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { code } = await context.params;
    const body = await req.json().catch(() => ({}));
    const reason =
      typeof body.reason === "string" && body.reason.trim()
        ? body.reason.trim()
        : "Cancelled by customer";

    const booking = await prisma.booking.findUnique({
      where: { bookingCode: code },
      include: { space: true },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (
      booking.customerEmail.toLowerCase() !== session.user.email.toLowerCase()
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (booking.status === "CANCELLED") {
      return NextResponse.json(
        { error: "Booking is already cancelled." },
        { status: 400 }
      );
    }

    const hoursUntil = hoursUntilIstSlot(booking.bookingDate, booking.startTime);
    if (hoursUntil < 0) {
      return NextResponse.json(
        { error: "Cannot cancel a booking that has already started." },
        { status: 400 }
      );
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

    return NextResponse.json({
      ok: true,
      booking: updated,
      refundPaise,
      refundPercent,
      tierLabel,
    });
  } catch (err) {
    console.error("POST /api/bookings/[code]/cancel error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to cancel booking",
      },
      { status: 500 }
    );
  }
}
