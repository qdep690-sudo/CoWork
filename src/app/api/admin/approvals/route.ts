import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { issueRazorpayRefund } from "@/lib/razorpay";
import { sendRegistrationDecisionEmail } from "@/lib/email";
import { sendBookingWhatsAppNotificationOnce } from "@/lib/booking-whatsapp";
import {
  sendBookingApprovedEmail,
  sendBookingRejectedEmail,
} from "@/lib/booking-emails";

const decisionSchema = z.object({
  kind: z.enum(["BOOKING", "MEMBERSHIP"]),
  id: z.string().min(1),
  action: z.enum(["APPROVE", "REJECT_AND_REFUND"]),
});

export async function GET() {
  try {
    await requireAdminSession();
    const [pendingBookings, memberships] = await Promise.all([
      prisma.booking.findMany({
        where: { status: "PENDING_APPROVAL", paymentStatus: "PAID" },
        include: { space: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.planSubscription.findMany({
        where: { status: "AWAITING_APPROVAL", paymentStatus: "PAID" },
        include: { plan: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    const grouped = new Map<string, typeof pendingBookings>();
    for (const booking of pendingBookings) {
      const key = booking.razorpayOrderId || booking.id;
      grouped.set(key, [...(grouped.get(key) || []), booking]);
    }
    const bookings = Array.from(grouped.values()).map((items) => ({
      ...items[0],
      totalAmountPaise: items.reduce((sum, item) => sum + item.totalAmountPaise, 0),
      occurrencesCount: items.length,
    }));

    return NextResponse.json({ bookings, memberships });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/approvals error:", err);
    return NextResponse.json(
      { error: "Failed to load registration approvals" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdminSession();
    const parsed = decisionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid approval request" }, { status: 400 });
    }
    const { kind, id, action } = parsed.data;
    const approved = action === "APPROVE";

    if (kind === "BOOKING") {
      const booking = await prisma.booking.findUnique({
        where: { id },
        include: { space: true, invoice: true },
      });
      if (!booking) {
        return NextResponse.json({ error: "Booking not found" }, { status: 404 });
      }

      const linkedBookings = booking.razorpayOrderId
        ? await prisma.booking.findMany({
            where: { razorpayOrderId: booking.razorpayOrderId },
            orderBy: { bookingDate: "asc" },
          })
        : [booking];
      if (
        linkedBookings.some(
          (item) =>
            item.status !== "PENDING_APPROVAL" ||
            item.paymentStatus !== "PAID"
        )
      ) {
        return NextResponse.json(
          { error: "This booking or one of its recurring sessions was already reviewed." },
          { status: 409 }
        );
      }

      const totalBookingAmountPaise = linkedBookings.reduce(
        (sum, item) => sum + item.totalAmountPaise,
        0
      );
      let refundStatus: string | undefined;

      if (approved) {
        const result = await prisma.booking.updateMany({
          where: {
            id: { in: linkedBookings.map((item) => item.id) },
            status: "PENDING_APPROVAL",
            paymentStatus: "PAID",
          },
          data: { status: "CONFIRMED" },
        });
        if (result.count !== linkedBookings.length) {
          return NextResponse.json(
            { error: "Booking review was updated by another admin." },
            { status: 409 }
          );
        }
      } else {
        const paymentId = booking.razorpayPaymentId;
        if (!paymentId) {
          return NextResponse.json(
            { error: "No payment reference is available for this booking." },
            { status: 409 }
          );
        }
        const totalRefundPaise = totalBookingAmountPaise;
        const claimed = await prisma.booking.updateMany({
          where: {
            id: { in: linkedBookings.map((item) => item.id) },
            status: "PENDING_APPROVAL",
            paymentStatus: "PAID",
          },
          data: { status: "REJECTING" },
        });
        if (claimed.count !== linkedBookings.length) {
          return NextResponse.json(
            { error: "Booking review was updated by another admin." },
            { status: 409 }
          );
        }

        let refund: Awaited<ReturnType<typeof issueRazorpayRefund>>;
        try {
          refund = await issueRazorpayRefund({
            paymentId,
            amountPaise: totalRefundPaise,
            notes: {
              bookingCode: booking.bookingCode,
              reason: "Booking rejected by admin",
            },
          });
          refundStatus = refund.status;
        } catch (err) {
          await prisma.booking.updateMany({
            where: {
              id: { in: linkedBookings.map((item) => item.id) },
              status: "REJECTING",
            },
            data: { status: "PENDING_APPROVAL" },
          });
          throw err;
        }

        await prisma.$transaction(async (tx) => {
          await tx.booking.updateMany({
            where: {
              id: { in: linkedBookings.map((item) => item.id) },
              status: "REJECTING",
            },
            data: {
              status: "CANCELLED",
              paymentStatus: "REFUNDED",
              cancelledAt: new Date(),
              cancellationReason: "Rejected by admin",
            },
          });
          await tx.booking.update({
            where: { id: booking.id },
            data: {
              refundAmountPaise: totalRefundPaise,
              razorpayRefundId: refund.id,
            },
          });
          await tx.paymentLog.create({
            data: {
              bookingId: booking.id,
              razorpayOrderId: booking.razorpayOrderId,
              razorpayPaymentId: paymentId,
              event: "admin.booking.rejected",
              amountPaise: totalRefundPaise,
              status: "REFUNDED",
              rawPayload: { refundId: refund.id, refundStatus: refund.status },
            },
          });
        });
      }

      const emailDetails = {
        bookingCode: booking.bookingCode,
        customerName: booking.customerName,
        customerEmail: booking.customerEmail,
        spaceName: booking.space.name,
        bookingDate: booking.bookingDate,
        startTime: booking.startTime,
        endTime: booking.endTime,
        durationType: booking.durationType,
        invoiceNumber: booking.invoice?.invoiceNumber,
        paymentId: booking.razorpayPaymentId,
        totalAmountPaise: totalBookingAmountPaise,
        sessions: linkedBookings.map((item) => ({
          bookingDate: item.bookingDate,
          startTime: item.startTime,
          endTime: item.endTime,
        })),
      };
      if (approved) {
        await sendBookingApprovedEmail(emailDetails);
        await sendBookingWhatsAppNotificationOnce("BOOKING_CONFIRMED", {
          bookingId: booking.id,
          bookingCode: booking.bookingCode,
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          whatsappOptIn: booking.whatsappOptIn,
          spaceName: booking.space.name,
          bookingDate: booking.bookingDate,
          startTime: booking.startTime,
          endTime: booking.endTime,
          totalAmountPaise: totalBookingAmountPaise,
          sessions: linkedBookings.map((item) => ({
            bookingDate: item.bookingDate,
            startTime: item.startTime,
            endTime: item.endTime,
          })),
        });
      } else {
        await sendBookingRejectedEmail({
          ...emailDetails,
          refundAmountPaise: totalBookingAmountPaise,
          refundStatus: refundStatus || "unknown",
        });
        await sendBookingWhatsAppNotificationOnce(
          "BOOKING_REJECTED",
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
            totalAmountPaise: totalBookingAmountPaise,
            sessions: linkedBookings.map((item) => ({
              bookingDate: item.bookingDate,
              startTime: item.startTime,
              endTime: item.endTime,
            })),
          },
          {
            amountPaise: totalBookingAmountPaise,
            status: refundStatus || "unknown",
          }
        );
      }
      return NextResponse.json({ ok: true });
    }

    const membership = await prisma.planSubscription.findUnique({
      where: { id },
      include: { plan: true },
    });
    if (!membership) {
      return NextResponse.json({ error: "Membership registration not found" }, { status: 404 });
    }
    if (
      membership.status !== "AWAITING_APPROVAL" ||
      membership.paymentStatus !== "PAID"
    ) {
      return NextResponse.json(
        { error: "This membership registration was already reviewed." },
        { status: 409 }
      );
    }

    if (approved) {
      const result = await prisma.planSubscription.updateMany({
        where: {
          id: membership.id,
          status: "AWAITING_APPROVAL",
          paymentStatus: "PAID",
        },
        data: { status: "ACTIVE" },
      });
      if (result.count !== 1) {
        return NextResponse.json(
          { error: "Membership review was updated by another admin." },
          { status: 409 }
        );
      }
    } else {
      if (!membership.razorpayPaymentId) {
        return NextResponse.json(
          { error: "No payment reference is available for this membership." },
          { status: 409 }
        );
      }
      const claimed = await prisma.planSubscription.updateMany({
        where: {
          id: membership.id,
          status: "AWAITING_APPROVAL",
          paymentStatus: "PAID",
        },
        data: { status: "REJECTING" },
      });
      if (claimed.count !== 1) {
        return NextResponse.json(
          { error: "Membership review was updated by another admin." },
          { status: 409 }
        );
      }

      let refund: Awaited<ReturnType<typeof issueRazorpayRefund>>;
      try {
        refund = await issueRazorpayRefund({
          paymentId: membership.razorpayPaymentId,
          amountPaise: membership.totalAmountPaise,
          notes: {
            subscriptionCode: membership.subscriptionCode,
            reason: "Membership registration rejected by admin",
          },
        });
      } catch (err) {
        await prisma.planSubscription.updateMany({
          where: { id: membership.id, status: "REJECTING" },
          data: { status: "AWAITING_APPROVAL" },
        });
        throw err;
      }

      await prisma.$transaction(async (tx) => {
        await tx.planSubscription.update({
          where: { id: membership.id },
          data: {
            status: "CANCELLED",
            paymentStatus: "REFUNDED",
            refundAmountPaise: membership.totalAmountPaise,
            razorpayRefundId: refund.id,
            cancellationReason: "Rejected by admin",
          },
        });
        await tx.paymentLog.create({
          data: {
            subscriptionId: membership.id,
            razorpayOrderId: membership.razorpayOrderId,
            razorpayPaymentId: membership.razorpayPaymentId,
            event: "admin.membership.rejected",
            amountPaise: membership.totalAmountPaise,
            status: "REFUNDED",
            rawPayload: { refundId: refund.id, refundStatus: refund.status },
          },
        });
      });
    }

    await sendRegistrationDecisionEmail({
      customerName: membership.customerName,
      customerEmail: membership.customerEmail,
      referenceCode: membership.subscriptionCode,
      offering: `${membership.plan.name} (${membership.startDate} to ${membership.endDate})`,
      approved,
      refundPaise: approved ? 0 : membership.totalAmountPaise,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("PATCH /api/admin/approvals error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process approval" },
      { status: 500 }
    );
  }
}
