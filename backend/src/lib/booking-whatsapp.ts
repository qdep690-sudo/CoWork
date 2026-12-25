import { prisma } from "./prisma";
import {
  sendWhatsAppTemplate,
  TwilioWhatsAppError,
} from "./twilio-whatsapp";
import { formatDateDisplay, formatTime12h } from "./time";
import { formatInr } from "./utils";

type BookingWhatsAppEvent =
  | "PAYMENT_RECEIVED"
  | "BOOKING_CONFIRMED"
  | "BOOKING_REJECTED"
  | "REFUND_COMPLETED";

interface BookingWhatsAppDetails {
  bookingId: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  whatsappOptIn: boolean;
  spaceName: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  totalAmountPaise: number;
  sessions?: Array<{
    bookingDate: string;
    startTime: string;
    endTime: string;
  }>;
}

const templateSidEnvironmentVariable: Record<BookingWhatsAppEvent, string> = {
  PAYMENT_RECEIVED: "TWILIO_WHATSAPP_PAYMENT_RECEIVED_CONTENT_SID",
  BOOKING_CONFIRMED: "TWILIO_WHATSAPP_BOOKING_CONFIRMED_CONTENT_SID",
  BOOKING_REJECTED: "TWILIO_WHATSAPP_BOOKING_REJECTED_CONTENT_SID",
  REFUND_COMPLETED: "TWILIO_WHATSAPP_REFUND_COMPLETED_CONTENT_SID",
};
const contentSidPattern = /^HX[a-fA-F0-9]{32}$/;

function scheduledSessions(details: BookingWhatsAppDetails): string {
  const sessions = details.sessions?.length
    ? details.sessions
    : [
        {
          bookingDate: details.bookingDate,
          startTime: details.startTime,
          endTime: details.endTime,
        },
      ];

  return sessions
    .map(
      (session) =>
        `${formatDateDisplay(session.bookingDate)}, ${formatTime12h(
          session.startTime
        )}-${formatTime12h(session.endTime)} IST`
    )
    .join("; ");
}

function getTemplateVariables(
  event: BookingWhatsAppEvent,
  details: BookingWhatsAppDetails,
  refund?: { amountPaise: number; status?: string; refundId?: string }
): Record<string, string> {
  const schedule = scheduledSessions(details);
  const amount = formatInr(details.totalAmountPaise, true);

  switch (event) {
    case "PAYMENT_RECEIVED":
      return {
        "1": details.customerName,
        "2": details.bookingCode,
        "3": details.spaceName,
        "4": schedule,
        "5": amount,
        "6": "Awaiting admin approval; not confirmed yet",
      };
    case "BOOKING_CONFIRMED":
      return {
        "1": details.customerName,
        "2": details.bookingCode,
        "3": details.spaceName,
        "4": schedule,
        "5": amount,
      };
    case "BOOKING_REJECTED":
      return {
        "1": details.customerName,
        "2": details.bookingCode,
        "3": details.spaceName,
        "4": schedule,
        "5": formatInr(refund?.amountPaise ?? 0, true),
        "6": refund?.status || "unknown",
      };
    case "REFUND_COMPLETED":
      return {
        "1": details.customerName,
        "2": details.bookingCode,
        "3": details.spaceName,
        "4": formatInr(refund?.amountPaise ?? 0, true),
        "5": refund?.refundId || "unavailable",
      };
  }
}

export async function sendBookingWhatsAppNotificationOnce(
  event: BookingWhatsAppEvent,
  details: BookingWhatsAppDetails,
  refund?: { amountPaise: number; status?: string; refundId?: string }
): Promise<void> {
  if (process.env.ENABLE_WHATSAPP !== "true") return;
  if (!details.whatsappOptIn) return;
  const refundId = refund?.refundId;
  if (event === "REFUND_COMPLETED" && !refundId) {
    console.error(
      "[Booking WhatsApp refund notification missing refund reference]",
      details.bookingCode
    );
    return;
  }

  const templateEnvironmentVariable = templateSidEnvironmentVariable[event];
  const contentSid = process.env[templateEnvironmentVariable]?.trim();
  if (!contentSid) {
    console.warn(
      "[Booking WhatsApp skipped - approved template SID missing]",
      event,
      templateEnvironmentVariable
    );
    return;
  }
  if (!contentSidPattern.test(contentSid)) {
    console.error(
      "[Booking WhatsApp skipped - invalid approved template SID]",
      event,
      templateEnvironmentVariable
    );
    return;
  }

  const dedupeKey =
    event === "REFUND_COMPLETED" && refundId
      ? `${details.bookingId}:${event}:${refundId}`
      : `${details.bookingId}:${event}`;
  try {
    const claim = await prisma.whatsAppNotification.createMany({
      data: [
        {
          dedupeKey,
          bookingId: details.bookingId,
          event,
          status: "PENDING",
        },
      ],
      skipDuplicates: true,
    });
    if (claim.count === 0) return;
  } catch (error) {
    console.error(
      "[Booking WhatsApp dedupe claim failed]",
      details.bookingCode,
      error instanceof Error ? error.name : "UNKNOWN"
    );
    return;
  }

  try {
    const message = await sendWhatsAppTemplate({
      to: details.customerPhone,
      contentSid,
      contentVariables: getTemplateVariables(event, details, refund),
    });
    try {
      await prisma.whatsAppNotification.updateMany({
        where: { dedupeKey },
        data: {
          status: "SENT",
          providerMessageSid: message.sid,
          sentAt: new Date(),
        },
      });
    } catch (error) {
      console.error(
        "[Booking WhatsApp status update failed]",
        details.bookingCode,
        error instanceof Error ? error.name : "UNKNOWN"
      );
    }
  } catch (error) {
    const providerCode =
      error instanceof TwilioWhatsAppError ? error.providerCode : undefined;
    console.error("[Booking WhatsApp send failed]", details.bookingCode, {
      kind: error instanceof TwilioWhatsAppError ? error.kind : "UNKNOWN",
      code: providerCode,
    });
    try {
      await prisma.whatsAppNotification.updateMany({
        where: { dedupeKey },
        data: {
          status: "FAILED",
          providerErrorCode:
            providerCode === undefined ? null : String(providerCode),
        },
      });
    } catch (statusError) {
      console.error(
        "[Booking WhatsApp failure status update failed]",
        details.bookingCode,
        statusError instanceof Error ? statusError.name : "UNKNOWN"
      );
    }
  }
}
