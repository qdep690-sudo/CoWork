import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn(),
  createMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { paymentLog: { createMany: mocks.createMany } },
}));
vi.mock("../lib/smtp-email", () => ({
  sendEmail: mocks.sendEmail,
  SmtpEmailError: class extends Error {
    code = "SEND_FAILED";
  },
}));

import {
  sendBookingApprovedEmail,
  sendBookingPaymentReceivedEmail,
  sendBookingRefundCompletedEmailOnce,
  sendBookingRejectedEmail,
} from "../lib/booking-emails";
import { formatDateDisplay, formatTime12h } from "../lib/time";

const bookingEmail = {
  bookingCode: "CWM-TEST",
  customerName: "Test Customer",
  customerEmail: "customer@example.com",
  spaceName: "Executive Meeting Room",
  bookingDate: "2026-12-20",
  startTime: "10:00",
  endTime: "12:00",
  durationType: "HOURLY" as const,
  totalAmountPaise: 100000,
  invoiceNumber: "INV-TEST",
  paymentId: "pay_test",
};

beforeEach(() => {
  mocks.sendEmail.mockReset().mockResolvedValue({ messageId: "test-message" });
  mocks.createMany.mockReset().mockResolvedValue({ count: 1 });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("booking SMTP notifications", () => {
  it("labels payment as received while making clear approval is still pending", async () => {
    await sendBookingPaymentReceivedEmail(bookingEmail);

    const message = mocks.sendEmail.mock.calls[0][0];
    expect(message.to).toBe(bookingEmail.customerEmail);
    expect(message.subject).toContain("awaiting approval");
    expect(message.text).toContain("awaiting admin approval");
    expect(message.text).toContain("not confirmed yet");
  });

  it("includes the booking and payment details in an approval email", async () => {
    await sendBookingApprovedEmail(bookingEmail);

    const message = mocks.sendEmail.mock.calls[0][0];
    expect(message.subject).toContain("Booking confirmed");
    expect(message.html).toContain("Your booking is confirmed");
    expect(message.html).toContain(bookingEmail.spaceName);
    expect(message.html).toContain(bookingEmail.invoiceNumber);
    expect(message.html).toContain(bookingEmail.paymentId);
    expect(message.text).toContain(formatDateDisplay(bookingEmail.bookingDate));
    expect(message.text).toContain(formatTime12h(bookingEmail.startTime));
    expect(message.text).toContain(formatTime12h(bookingEmail.endTime));
  });

  it("reports a pending refund as initiated, not completed", async () => {
    await sendBookingRejectedEmail({
      ...bookingEmail,
      refundAmountPaise: bookingEmail.totalAmountPaise,
      refundStatus: "pending",
    });

    const message = mocks.sendEmail.mock.calls[0][0];
    expect(message.text).toContain("Current status: pending");
    expect(message.text).toContain(formatDateDisplay(bookingEmail.bookingDate));
    expect(message.text).not.toContain("refund has been processed");
  });

  it("uses the refund ID to send a refund-completion email only once", async () => {
    const refund = {
      refundId: "rfnd_test",
      paymentId: bookingEmail.paymentId,
      bookingId: "booking-id",
      bookingCode: bookingEmail.bookingCode,
      customerName: bookingEmail.customerName,
      customerEmail: bookingEmail.customerEmail,
      spaceName: bookingEmail.spaceName,
      refundAmountPaise: bookingEmail.totalAmountPaise,
    };

    await sendBookingRefundCompletedEmailOnce(refund);
    mocks.createMany.mockResolvedValueOnce({ count: 0 });
    await sendBookingRefundCompletedEmailOnce(refund);

    expect(mocks.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true })
    );
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail.mock.calls[0][0].subject).toContain(
      "Refund processed"
    );
  });

  it("does not throw if the SMTP provider fails", async () => {
    mocks.sendEmail.mockRejectedValueOnce(new Error("SMTP failure"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(sendBookingApprovedEmail(bookingEmail)).resolves.toBeUndefined();
  });
});
