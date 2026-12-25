import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createMany: vi.fn(),
  updateMany: vi.fn(),
  sendWhatsAppTemplate: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    whatsAppNotification: {
      createMany: mocks.createMany,
      updateMany: mocks.updateMany,
    },
  },
}));
vi.mock("../lib/twilio-whatsapp", () => ({
  sendWhatsAppTemplate: mocks.sendWhatsAppTemplate,
  TwilioWhatsAppError: class extends Error {
    constructor(
      message: string,
      readonly kind: string,
      readonly providerCode?: string | number
    ) {
      super(message);
    }
  },
}));

import { sendBookingWhatsAppNotificationOnce } from "../lib/booking-whatsapp";
import { TwilioWhatsAppError } from "../lib/twilio-whatsapp";

const templateVariables = [
  "TWILIO_WHATSAPP_PAYMENT_RECEIVED_CONTENT_SID",
  "TWILIO_WHATSAPP_BOOKING_CONFIRMED_CONTENT_SID",
  "TWILIO_WHATSAPP_BOOKING_REJECTED_CONTENT_SID",
  "TWILIO_WHATSAPP_REFUND_COMPLETED_CONTENT_SID",
] as const;
const originalTemplateVariables = Object.fromEntries(
  templateVariables.map((key) => [key, process.env[key]])
);

const details = {
  bookingId: "booking-test",
  bookingCode: "CWM-TEST",
  customerName: "Test Customer",
  customerPhone: "98455 40209",
  whatsappOptIn: true,
  spaceName: "Executive Meeting Room",
  bookingDate: "2026-12-20",
  startTime: "10:00",
  endTime: "12:00",
  totalAmountPaise: 100000,
};

beforeEach(() => {
  templateVariables.forEach((key, index) => {
    process.env[key] = `HX${String(index + 1).repeat(32)}`;
  });
  mocks.createMany.mockReset().mockResolvedValue({ count: 1 });
  mocks.updateMany.mockReset().mockResolvedValue({ count: 1 });
  mocks.sendWhatsAppTemplate.mockReset().mockResolvedValue({
    sid: "SMtest",
    status: "queued",
  });
});

afterEach(() => {
  for (const key of templateVariables) {
    const value = originalTemplateVariables[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.restoreAllMocks();
});

describe("booking Twilio WhatsApp notifications", () => {
  it("sends payment received with the approval-pending state", async () => {
    await sendBookingWhatsAppNotificationOnce("PAYMENT_RECEIVED", details);

    expect(mocks.createMany).toHaveBeenCalledWith({
      data: [
        {
          dedupeKey: "booking-test:PAYMENT_RECEIVED",
          bookingId: "booking-test",
          event: "PAYMENT_RECEIVED",
          status: "PENDING",
        },
      ],
      skipDuplicates: true,
    });
    expect(mocks.sendWhatsAppTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        to: details.customerPhone,
        contentSid: process.env.TWILIO_WHATSAPP_PAYMENT_RECEIVED_CONTENT_SID,
        contentVariables: expect.objectContaining({
          "1": details.customerName,
          "2": details.bookingCode,
          "6": "Awaiting admin approval; not confirmed yet",
        }),
      })
    );
    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "SENT", providerMessageSid: "SMtest" }),
      })
    );
  });

  it("does not message customers who have not opted in", async () => {
    await sendBookingWhatsAppNotificationOnce("PAYMENT_RECEIVED", {
      ...details,
      whatsappOptIn: false,
    });

    expect(mocks.createMany).not.toHaveBeenCalled();
    expect(mocks.sendWhatsAppTemplate).not.toHaveBeenCalled();
  });

  it("skips a notification when its approved template is not configured", async () => {
    delete process.env.TWILIO_WHATSAPP_PAYMENT_RECEIVED_CONTENT_SID;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await sendBookingWhatsAppNotificationOnce("PAYMENT_RECEIVED", details);

    expect(mocks.createMany).not.toHaveBeenCalled();
    expect(mocks.sendWhatsAppTemplate).not.toHaveBeenCalled();
  });

  it("skips a malformed event template SID without exposing its value", async () => {
    process.env.TWILIO_WHATSAPP_BOOKING_CONFIRMED_CONTENT_SID = "invalid";
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await sendBookingWhatsAppNotificationOnce("BOOKING_CONFIRMED", details);

    expect(mocks.createMany).not.toHaveBeenCalled();
    expect(mocks.sendWhatsAppTemplate).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith(
      "[Booking WhatsApp skipped - invalid approved template SID]",
      "BOOKING_CONFIRMED",
      "TWILIO_WHATSAPP_BOOKING_CONFIRMED_CONTENT_SID"
    );
  });

  it("does not send a duplicate event", async () => {
    mocks.createMany.mockResolvedValueOnce({ count: 0 });

    await sendBookingWhatsAppNotificationOnce("BOOKING_CONFIRMED", details);

    expect(mocks.sendWhatsAppTemplate).not.toHaveBeenCalled();
  });

  it("includes the current refund status for rejected bookings", async () => {
    await sendBookingWhatsAppNotificationOnce("BOOKING_REJECTED", details, {
      amountPaise: 100000,
      status: "pending",
    });

    expect(mocks.sendWhatsAppTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        contentSid: process.env.TWILIO_WHATSAPP_BOOKING_REJECTED_CONTENT_SID,
        contentVariables: expect.objectContaining({
          "5": "₹1,000.00",
          "6": "pending",
        }),
      })
    );
  });

  it("notifies only the processed-refund event and records its reference", async () => {
    await sendBookingWhatsAppNotificationOnce("REFUND_COMPLETED", details, {
      amountPaise: 100000,
      refundId: "rfnd-test",
    });

    expect(mocks.sendWhatsAppTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        contentSid: process.env.TWILIO_WHATSAPP_REFUND_COMPLETED_CONTENT_SID,
        contentVariables: expect.objectContaining({
          "4": "₹1,000.00",
          "5": "rfnd-test",
        }),
      })
    );
    expect(mocks.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            dedupeKey: "booking-test:REFUND_COMPLETED:rfnd-test",
          }),
        ],
      })
    );
  });

  it("records provider failures without throwing into booking workflows", async () => {
    mocks.sendWhatsAppTemplate.mockRejectedValueOnce(
      new TwilioWhatsAppError("send failed", "SEND_FAILED", 21655)
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(
      sendBookingWhatsAppNotificationOnce("BOOKING_CONFIRMED", details)
    ).resolves.toBeUndefined();
    expect(mocks.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: "FAILED", providerErrorCode: "21655" },
      })
    );
  });
});
