import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { assertRangeAvailableTx } from "@/lib/availability";
import { calculateBookingPrice, splitTaxFreeAmount } from "@/lib/pricing";
import { generateCode } from "@/lib/utils";
import { issueRazorpayRefund } from "@/lib/razorpay";
import { sendCancellationEmail } from "@/lib/email";
import type { InvoiceLineItem } from "@/lib/invoice-pdf";

const walkinSchema = z.object({
  spaceId: z.string().min(1),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  durationType: z.enum(["HOURLY", "HALF_DAY", "FULL_DAY"]),
  seats: z.number().int().min(1).max(20).default(1),
  customerName: z.string().min(2),
  customerEmail: z.string().email().toLowerCase(),
  customerPhone: z.string().min(10),
  customerCompany: z.string().optional(),
  customTotalPaise: z.number().int().min(0).optional(),
  notes: z.string().optional(),
});

const patchBookingSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["CANCEL_AND_REFUND", "MARK_COMPLETED", "CONFIRM_WALKIN"]),
  refundPercent: z.number().min(0).max(100).default(100),
  reason: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    await requireAdminSession();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    const q = searchParams.get("q")?.trim();

    const bookings = await prisma.booking.findMany({
      where: {
        status: status && status !== "ALL" ? (status as never) : { not: "EXPIRED" },
        ...(dateFrom || dateTo
          ? {
              bookingDate: {
                ...(dateFrom ? { gte: dateFrom } : {}),
                ...(dateTo ? { lte: dateTo } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { bookingCode: { contains: q, mode: "insensitive" } },
                { customerName: { contains: q, mode: "insensitive" } },
                { customerEmail: { contains: q, mode: "insensitive" } },
                { customerPhone: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: { space: true, invoice: true },
      orderBy: [{ bookingDate: "desc" }, { createdAt: "desc" }],
      take: 200,
    });

    return NextResponse.json({ bookings });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to load bookings" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await requireAdminSession();
    const body = await req.json();
    const parsed = walkinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid walk-in data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const space = await prisma.space.findUnique({
      where: { id: data.spaceId },
    });
    if (!space) {
      return NextResponse.json({ error: "Space not found" }, { status: 404 });
    }

    const computed = calculateBookingPrice({
      space,
      startTime: data.startTime,
      endTime: data.endTime,
      durationType: data.durationType,
      seats: data.seats,
      addons: [],
    });

    const totalAmountPaise =
      data.customTotalPaise !== undefined
        ? data.customTotalPaise
        : computed.totalAmountPaise;
    const { baseAmountPaise, gstAmountPaise, cgstPaise, sgstPaise } =
      splitTaxFreeAmount(totalAmountPaise);

    const bookingCode = generateCode("WLK");
    const invoiceNumber = generateCode("INV-CWM");

    const user = await prisma.user.upsert({
      where: { email: data.customerEmail },
      update: {
        name: data.customerName,
        phone: data.customerPhone,
      },
      create: {
        email: data.customerEmail,
        name: data.customerName,
        phone: data.customerPhone,
        company: data.customerCompany || null,
      },
    });

    const created = await prisma.$transaction(
      async (tx) => {
        await assertRangeAvailableTx(tx, {
          space,
          bookingDate: data.bookingDate,
          startTime: data.startTime,
          endTime: data.endTime,
          seats: data.seats,
        });

        const booking = await tx.booking.create({
          data: {
            bookingCode,
            userId: user.id,
            spaceId: space.id,
            bookingDate: data.bookingDate,
            startTime: data.startTime,
            endTime: data.endTime,
            durationType: data.durationType,
            seats: data.seats,
            addonsJson: [],
            customerName: data.customerName,
            customerEmail: data.customerEmail,
            customerPhone: data.customerPhone,
            customerCompany: data.customerCompany || null,
            baseAmountPaise,
            gstAmountPaise,
            totalAmountPaise,
            status: "CONFIRMED",
            paymentStatus: "PAID",
            source: "WALK_IN",
            notes: data.notes || "Walk-in booking added by admin",
          },
          include: { space: true },
        });

        const lineItems: InvoiceLineItem[] = [
          {
            description: `${space.name} on ${data.bookingDate} (${data.startTime}–${data.endTime}) [Walk-in]`,
            qty: data.seats,
            amountPaise: totalAmountPaise,
          },
        ];

        await tx.invoice.create({
          data: {
            invoiceNumber,
            bookingId: booking.id,
            customerName: data.customerName,
            customerEmail: data.customerEmail,
            customerPhone: data.customerPhone,
            customerCompany: data.customerCompany || null,
            lineItemsJson: lineItems as unknown as object,
            subtotalPaise: totalAmountPaise,
            cgstPaise,
            sgstPaise,
            totalPaise: totalAmountPaise,
          },
        });

        return booking;
      },
      { isolationLevel: "Serializable" }
    );

    return NextResponse.json({ booking: created });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not create walk-in booking",
      },
      { status: 409 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireAdminSession();
    const body = await req.json();
    const parsed = patchBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const booking = await prisma.booking.findUnique({
      where: { id: parsed.data.id },
      include: { space: true },
    });
    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (parsed.data.action === "MARK_COMPLETED") {
      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "COMPLETED" },
      });
      return NextResponse.json({ booking: updated });
    }

    if (parsed.data.action === "CONFIRM_WALKIN") {
      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "CONFIRMED", paymentStatus: "PAID" },
      });
      return NextResponse.json({ booking: updated });
    }

    // CANCEL_AND_REFUND
    const refundPaise =
      booking.paymentStatus === "PAID"
        ? Math.round(
            (booking.totalAmountPaise * parsed.data.refundPercent) / 100
          )
        : 0;

    let razorpayRefundId: string | null = null;
    if (refundPaise > 0 && booking.razorpayPaymentId) {
      const refund = await issueRazorpayRefund({
        paymentId: booking.razorpayPaymentId,
        amountPaise: refundPaise,
        notes: {
          bookingCode: booking.bookingCode,
          reason: parsed.data.reason || "Admin cancellation",
        },
      });
      razorpayRefundId = refund.id;
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: parsed.data.reason || "Cancelled by admin",
        refundAmountPaise: refundPaise,
        razorpayRefundId,
        paymentStatus:
          refundPaise === 0
            ? booking.paymentStatus
            : parsed.data.refundPercent === 100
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
      tierLabel: `Admin processed (${parsed.data.refundPercent}% refund)`,
    });

    return NextResponse.json({ booking: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update booking",
      },
      { status: 500 }
    );
  }
}
