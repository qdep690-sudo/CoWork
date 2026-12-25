import { prisma } from "./prisma";
import { formatInr } from "./utils";
import { formatDateDisplay, formatTime12h, timeToMinutes } from "./time";
import { sendEmail, SmtpEmailError } from "./smtp-email";

interface BookingSession {
  bookingDate: string;
  startTime: string;
  endTime: string;
}

interface BookingEmailDetails {
  bookingCode: string;
  customerName: string;
  customerEmail: string;
  spaceName: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  durationType: "HOURLY" | "HALF_DAY" | "FULL_DAY";
  totalAmountPaise: number;
  invoiceNumber?: string | null;
  paymentId?: string | null;
  sessions?: BookingSession[];
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function durationLabel(params: Pick<BookingEmailDetails, "startTime" | "endTime" | "durationType">) {
  const hours =
    (timeToMinutes(params.endTime) - timeToMinutes(params.startTime)) / 60;
  const label =
    params.durationType === "FULL_DAY"
      ? "Full day"
      : params.durationType === "HALF_DAY"
      ? "Half day"
      : `${hours} ${hours === 1 ? "hour" : "hours"}`;
  return `${label} (${hours} ${hours === 1 ? "hour" : "hours"})`;
}

function scheduleHtml(params: BookingEmailDetails): string {
  const sessions = params.sessions?.length
    ? params.sessions
    : [
        {
          bookingDate: params.bookingDate,
          startTime: params.startTime,
          endTime: params.endTime,
        },
      ];

  return sessions
    .map(
      (session) =>
        `<li>${escapeHtml(formatDateDisplay(session.bookingDate))}: ${escapeHtml(
          formatTime12h(session.startTime)
        )}–${escapeHtml(formatTime12h(session.endTime))} IST</li>`
    )
    .join("");
}

function scheduleText(params: BookingEmailDetails): string {
  const sessions = params.sessions?.length
    ? params.sessions
    : [
        {
          bookingDate: params.bookingDate,
          startTime: params.startTime,
          endTime: params.endTime,
        },
      ];

  return sessions
    .map(
      (session) =>
        `${formatDateDisplay(session.bookingDate)}: ${formatTime12h(
          session.startTime
        )}-${formatTime12h(session.endTime)} IST`
    )
    .join("; ");
}

async function sendBookingEmail(
  event: string,
  params: Pick<BookingEmailDetails, "bookingCode" | "customerEmail"> & {
    subject: string;
    html: string;
    text: string;
  }
): Promise<void> {
  try {
    await sendEmail({
      to: params.customerEmail,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
  } catch (error) {
    const code =
      error instanceof SmtpEmailError
        ? error.code
        : error instanceof Error
        ? error.name
        : "UNKNOWN";
    console.error(`[Booking email ${event} failed]`, params.bookingCode, code);
  }
}

export async function sendBookingPaymentReceivedEmail(
  params: BookingEmailDetails
): Promise<void> {
  const bookingCode = escapeHtml(params.bookingCode);
  const spaceName = escapeHtml(params.spaceName);
  const amount = formatInr(params.totalAmountPaise, true);
  const invoiceNumber = escapeHtml(params.invoiceNumber || "Pending");
  const paymentId = escapeHtml(params.paymentId || "Unavailable");
  const schedule = scheduleHtml(params);
  const duration = escapeHtml(durationLabel(params));

  await sendBookingEmail("payment received", {
    bookingCode: params.bookingCode,
    customerEmail: params.customerEmail,
    subject: `Payment received — booking awaiting approval (${params.bookingCode})`,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#172033"><h1>Payment received</h1><p>Hello ${escapeHtml(params.customerName)},</p><p>We received your payment. Your booking is <strong>awaiting admin approval</strong>; it is not confirmed yet. We’ll email you again after it has been reviewed.</p><p><strong>Space:</strong> ${spaceName}<br/><strong>Duration:</strong> ${duration}<br/><strong>Payment received:</strong> ${amount}<br/><strong>Invoice:</strong> ${invoiceNumber}<br/><strong>Payment reference:</strong> ${paymentId}</p><p><strong>Scheduled session${params.sessions && params.sessions.length > 1 ? "s" : ""}:</strong></p><ul>${schedule}</ul><p>Booking ID: ${bookingCode}</p></div>`,
    text: `Hello ${params.customerName}, we received your payment of ${amount}. Your booking is awaiting admin approval and is not confirmed yet. Space: ${params.spaceName}. Duration: ${duration}. Invoice: ${params.invoiceNumber || "Pending"}. Payment reference: ${params.paymentId || "Unavailable"}. Sessions: ${params.sessions?.map((session) => `${formatDateDisplay(session.bookingDate)} ${formatTime12h(session.startTime)}-${formatTime12h(session.endTime)} IST`).join("; ") || `${formatDateDisplay(params.bookingDate)} ${formatTime12h(params.startTime)}-${formatTime12h(params.endTime)} IST`}. Booking ID: ${params.bookingCode}.`,
  });
}

export async function sendBookingApprovedEmail(
  params: BookingEmailDetails
): Promise<void> {
  const bookingCode = escapeHtml(params.bookingCode);
  const sessions = scheduleHtml(params);
  const amount = formatInr(params.totalAmountPaise, true);
  const duration = escapeHtml(durationLabel(params));

  await sendBookingEmail("approved", {
    bookingCode: params.bookingCode,
    customerEmail: params.customerEmail,
    subject: `Booking confirmed — ${params.bookingCode}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#172033"><h1>Your booking is confirmed</h1><p>Hello ${escapeHtml(params.customerName)}, our team approved your booking.</p><p><strong>Space:</strong> ${escapeHtml(params.spaceName)}<br/><strong>Duration:</strong> ${duration}<br/><strong>Amount paid:</strong> ${amount}<br/><strong>Invoice:</strong> ${escapeHtml(params.invoiceNumber || "Unavailable")}<br/><strong>Payment reference:</strong> ${escapeHtml(params.paymentId || "Unavailable")}</p><p><strong>Scheduled session${params.sessions && params.sessions.length > 1 ? "s" : ""}:</strong></p><ul>${sessions}</ul><p>Booking ID: ${bookingCode}</p></div>`,
    text: `Hello ${params.customerName}, your booking has been approved and is confirmed. Space: ${params.spaceName}. Scheduled sessions: ${scheduleText(params)}. Duration: ${duration}. Amount paid: ${amount}. Invoice: ${params.invoiceNumber || "Unavailable"}. Payment reference: ${params.paymentId || "Unavailable"}. Booking ID: ${params.bookingCode}.`,
  });
}

export async function sendBookingRejectedEmail(
  params: BookingEmailDetails & {
    refundAmountPaise: number;
    refundStatus: string;
  }
): Promise<void> {
  const status = params.refundStatus.toLowerCase();
  const refundMessage =
    status === "processed"
      ? `Razorpay reports the refund of ${formatInr(params.refundAmountPaise, true)} as processed.`
      : `A refund of ${formatInr(params.refundAmountPaise, true)} has been initiated with Razorpay. Current status: ${params.refundStatus}. We’ll send a separate email when Razorpay reports it as processed.`;
  const schedule = scheduleHtml(params);

  await sendBookingEmail("rejected", {
    bookingCode: params.bookingCode,
    customerEmail: params.customerEmail,
    subject: `Booking not approved — ${params.bookingCode}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#172033"><h1>Your booking was not approved</h1><p>Hello ${escapeHtml(params.customerName)}, we’re unable to approve your booking for <strong>${escapeHtml(params.spaceName)}</strong> at these scheduled sessions:</p><ul>${schedule}</ul><p>${escapeHtml(refundMessage)}</p><p>Booking ID: ${escapeHtml(params.bookingCode)}</p></div>`,
    text: `Hello ${params.customerName}, your booking ${params.bookingCode} for ${params.spaceName} at these scheduled sessions: ${scheduleText(params)} was not approved. ${refundMessage}`,
  });
}

export async function sendBookingRefundCompletedEmailOnce(params: {
  refundId: string;
  paymentId: string;
  bookingId: string;
  bookingCode: string;
  customerName: string;
  customerEmail: string;
  spaceName: string;
  refundAmountPaise: number;
}): Promise<void> {
  try {
    const result = await prisma.paymentLog.createMany({
      data: [
        {
          bookingId: params.bookingId,
          razorpayRefundId: params.refundId,
          razorpayPaymentId: params.paymentId,
          event: "webhook.refund.processed",
          amountPaise: params.refundAmountPaise,
          status: "REFUNDED",
          rawPayload: { refundId: params.refundId },
        },
      ],
      skipDuplicates: true,
    });
    if (result.count === 0) return;
  } catch (error) {
    const code =
      error instanceof Error ? error.name : "UNKNOWN";
    console.error("[Booking refund email dedupe failed]", params.bookingCode, code);
    return;
  }

  const amount = formatInr(params.refundAmountPaise, true);
  await sendBookingEmail("refund completed", {
    bookingCode: params.bookingCode,
    customerEmail: params.customerEmail,
    subject: `Refund processed — ${params.bookingCode}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#172033"><h1>Your refund has been processed</h1><p>Hello ${escapeHtml(params.customerName)}, Razorpay has reported the refund for your booking as processed.</p><p><strong>Booking:</strong> ${escapeHtml(params.bookingCode)}<br/><strong>Space:</strong> ${escapeHtml(params.spaceName)}<br/><strong>Refund amount:</strong> ${amount}<br/><strong>Refund reference:</strong> ${escapeHtml(params.refundId)}</p><p>Your bank or payment provider may take additional time to reflect the funds.</p></div>`,
    text: `Hello ${params.customerName}, Razorpay has reported your refund as processed. Booking: ${params.bookingCode}. Space: ${params.spaceName}. Refund amount: ${amount}. Refund reference: ${params.refundId}. Your bank or payment provider may take additional time to reflect the funds.`,
  });
}
