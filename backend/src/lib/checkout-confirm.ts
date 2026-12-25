import { prisma } from "./prisma";
import { splitTaxFreeAmount } from "./pricing";
import { generateCode } from "./utils";
import {
  sendBookingConfirmationEmail,
  sendPlanConfirmationEmail,
} from "./email";
import { sendBookingWhatsAppNotificationOnce } from "./booking-whatsapp";
import {
  sendBookingPaymentReceivedEmail,
  sendOwnerBookingNotificationEmail,
} from "./booking-emails";
import type { InvoiceLineItem } from "./invoice-pdf";

export async function confirmBookingOrder(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  eventSource: string;
  rawPayload: object;
}) {
  const {
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    eventSource,
    rawPayload,
  } = params;

  const bookings = await prisma.booking.findMany({
    where: { razorpayOrderId },
    include: { space: true, invoice: true },
    orderBy: { bookingDate: "asc" },
  });

  if (bookings.length === 0) {
    return null;
  }

  const primary = bookings[0];

  if (
    primary.paymentStatus === "PAID" &&
    (primary.status === "PENDING_APPROVAL" || primary.status === "CONFIRMED")
  ) {
    return { bookings, invoice: primary.invoice, alreadyConfirmed: true };
  }

  const totalOrderPaise = bookings.reduce(
    (sum, b) => sum + b.totalAmountPaise,
    0
  );
  const { cgstPaise, sgstPaise } =
    splitTaxFreeAmount(totalOrderPaise);

  const invoiceNumber = generateCode("INV-CWM");
  const lineItems: InvoiceLineItem[] = bookings.map((b) => ({
    description: `${b.space.name} on ${b.bookingDate} (${b.startTime}–${b.endTime})`,
    qty: b.seats,
    amountPaise: b.totalAmountPaise,
  }));

  const result = await prisma.$transaction(async (tx) => {
    const transition = await tx.booking.updateMany({
      where: {
        razorpayOrderId,
        status: { in: ["HOLD", "EXPIRED"] },
        paymentStatus: { in: ["PENDING", "FAILED"] },
      },
      data: {
        status: "PENDING_APPROVAL",
        paymentStatus: "PAID",
        razorpayPaymentId,
        holdExpiresAt: null,
      },
    });

    if (transition.count !== bookings.length) {
      const current = await tx.booking.findMany({
        where: { razorpayOrderId },
        select: { status: true, paymentStatus: true },
      });
      if (
        current.length !== bookings.length ||
        !current.every(
          (booking) =>
            booking.paymentStatus === "PAID" &&
            (booking.status === "PENDING_APPROVAL" ||
              booking.status === "CONFIRMED")
        )
      ) {
        throw new Error("Booking payment state changed before confirmation.");
      }

      return {
        invoice: await tx.invoice.findUnique({ where: { bookingId: primary.id } }),
        paymentTransitioned: false,
      };
    }

    if (primary.couponCode) {
      await tx.coupon.updateMany({
        where: { code: primary.couponCode },
        data: { usedCount: { increment: 1 } },
      });
    }

    const invoice = await tx.invoice.upsert({
      where: { bookingId: primary.id },
      update: {},
      create: {
        invoiceNumber,
        bookingId: primary.id,
        customerName: primary.customerName,
        customerEmail: primary.customerEmail,
        customerPhone: primary.customerPhone,
        customerCompany: primary.customerCompany,
        lineItemsJson: lineItems as unknown as object,
        subtotalPaise: totalOrderPaise,
        cgstPaise,
        sgstPaise,
        totalPaise: totalOrderPaise,
      },
    });

    await tx.paymentLog.create({
      data: {
        bookingId: primary.id,
        razorpayOrderId,
        razorpayPaymentId,
        event: eventSource,
        amountPaise: totalOrderPaise,
        status: "PAID",
        rawPayload: {
          ...rawPayload,
          signatureVerified: Boolean(razorpaySignature),
        },
      },
    });

    return { invoice, paymentTransitioned: true };
  });

  if (!result.paymentTransitioned) {
    const currentBookings = await prisma.booking.findMany({
      where: { razorpayOrderId },
      include: { space: true, invoice: true },
      orderBy: { bookingDate: "asc" },
    });
    return {
      bookings: currentBookings,
      invoice: result.invoice,
      alreadyConfirmed: true,
    };
  }

  const confirmedInvoiceNumber = result.invoice?.invoiceNumber || invoiceNumber;

  await sendBookingConfirmationEmail({
    bookingCode: primary.bookingCode,
    invoiceNumber: confirmedInvoiceNumber,
    spaceName: primary.space.name,
    bookingDate: primary.bookingDate,
    startTime: primary.startTime,
    endTime: primary.endTime,
    customerName: primary.customerName,
    customerEmail: primary.customerEmail,
    customerPhone: primary.customerPhone,
    totalAmountPaise: totalOrderPaise,
  }, { sendCustomerEmail: false });

  const bookingEmailDetails = {
    bookingCode: primary.bookingCode,
    invoiceNumber: confirmedInvoiceNumber,
    paymentId: razorpayPaymentId,
    spaceName: primary.space.name,
    bookingDate: primary.bookingDate,
    startTime: primary.startTime,
    endTime: primary.endTime,
    durationType: primary.durationType,
    customerName: primary.customerName,
    customerEmail: primary.customerEmail,
    customerPhone: primary.customerPhone,
    totalAmountPaise: totalOrderPaise,
    sessions: bookings.map((booking) => ({
      bookingDate: booking.bookingDate,
      startTime: booking.startTime,
      endTime: booking.endTime,
    })),
  };

  await sendBookingPaymentReceivedEmail(bookingEmailDetails);
  await sendOwnerBookingNotificationEmail(bookingEmailDetails);

  await sendBookingWhatsAppNotificationOnce("PAYMENT_RECEIVED", {
    bookingId: primary.id,
    bookingCode: primary.bookingCode,
    customerName: primary.customerName,
    customerPhone: primary.customerPhone,
    whatsappOptIn: primary.whatsappOptIn,
    spaceName: primary.space.name,
    bookingDate: primary.bookingDate,
    startTime: primary.startTime,
    endTime: primary.endTime,
    totalAmountPaise: totalOrderPaise,
    sessions: bookings.map((booking) => ({
      bookingDate: booking.bookingDate,
      startTime: booking.startTime,
      endTime: booking.endTime,
    })),
  });

  return {
    bookings,
    invoice: result.invoice,
    alreadyConfirmed: false,
  };
}

export async function confirmPlanOrder(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  eventSource: string;
  rawPayload: object;
}) {
  const { razorpayOrderId, razorpayPaymentId, eventSource, rawPayload } =
    params;

  const sub = await prisma.planSubscription.findUnique({
    where: { razorpayOrderId },
    include: { plan: true, invoice: true },
  });

  if (!sub) return null;

  if (
    sub.paymentStatus === "PAID" &&
    (sub.status === "ACTIVE" || sub.status === "AWAITING_APPROVAL")
  ) {
    return { subscription: sub, invoice: sub.invoice, alreadyConfirmed: true };
  }

  const { cgstPaise, sgstPaise } = splitTaxFreeAmount(
    sub.totalAmountPaise
  );
  const invoiceNumber = generateCode("INV-CWM");
  const lineItems: InvoiceLineItem[] = [
    {
      description: `${sub.plan.name} (${sub.startDate} to ${sub.endDate})`,
      qty: 1,
      amountPaise: sub.totalAmountPaise,
    },
  ];

  const result = await prisma.$transaction(async (tx) => {
    const updatedSub = await tx.planSubscription.update({
      where: { id: sub.id },
      data: {
        status: "AWAITING_APPROVAL",
        paymentStatus: "PAID",
        razorpayPaymentId,
      },
      include: { plan: true },
    });

    if (sub.couponCode) {
      await tx.coupon.updateMany({
        where: { code: sub.couponCode },
        data: { usedCount: { increment: 1 } },
      });
    }

    const invoice = await tx.invoice.upsert({
      where: { subscriptionId: sub.id },
      update: {},
      create: {
        invoiceNumber,
        subscriptionId: sub.id,
        customerName: sub.customerName,
        customerEmail: sub.customerEmail,
        customerPhone: sub.customerPhone,
        customerCompany: sub.customerCompany,
        lineItemsJson: lineItems as unknown as object,
        subtotalPaise: sub.totalAmountPaise,
        cgstPaise,
        sgstPaise,
        totalPaise: sub.totalAmountPaise,
      },
    });

    await tx.paymentLog.create({
      data: {
        subscriptionId: sub.id,
        razorpayOrderId,
        razorpayPaymentId,
        event: eventSource,
        amountPaise: sub.totalAmountPaise,
        status: "PAID",
        rawPayload,
      },
    });

    return { updatedSub, invoice };
  });

  await sendPlanConfirmationEmail({
    subscriptionCode: sub.subscriptionCode,
    invoiceNumber: result.invoice.invoiceNumber,
    planName: sub.plan.name,
    startDate: sub.startDate,
    endDate: sub.endDate,
    customerName: sub.customerName,
    customerEmail: sub.customerEmail,
    totalAmountPaise: sub.totalAmountPaise,
  });

  return {
    subscription: result.updatedSub,
    invoice: result.invoice,
    alreadyConfirmed: false,
  };
}
