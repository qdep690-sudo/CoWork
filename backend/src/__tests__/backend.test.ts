import crypto from "node:crypto";
import http from "node:http";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app";
import { signUserToken, verifyUserToken, hashOtp } from "../lib/auth";
import { signAdminToken, verifyAdminToken } from "../lib/admin-auth";
import {
  calculateBookingPrice,
  calculateRefundAmount,
  splitTaxFreeAmount,
} from "../lib/pricing";
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../lib/razorpay";
import { generateInvoicePdfBuffer } from "../lib/invoice-pdf";
import { DEFAULT_CANCELLATION_POLICY } from "../lib/constants";
import { createBookingOrderSchema } from "../lib/validation";
import {
  sendBookingPaymentReceivedEmail,
  sendOwnerBookingNotificationEmail,
} from "../lib/booking-emails";
import * as smtpEmail from "../lib/smtp-email";
import { sendBookingWhatsAppNotificationOnce } from "../lib/booking-whatsapp";
import { sendBookingConfirmationWhatsApp } from "../lib/whatsapp";
import {
  assertRangeAvailableTx,
  getDayAvailability,
  SLOT_CONFLICT_MESSAGE,
  SlotConflictError,
} from "../lib/availability";
import { prisma } from "../lib/prisma";
import { addDaysToDateString, getIstTodayString } from "../lib/time";

describe("Express Backend CORS, Health & Cookie Auth", () => {
  it("allows http://localhost:5173 with credentials and blocks unknown origins", async () => {
    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      const okRes = await fetch(`${base}/api/health`, {
        headers: { Origin: "http://localhost:5173" },
      });
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get("access-control-allow-origin")).toBe(
        "http://localhost:5173"
      );
      expect(okRes.headers.get("access-control-allow-credentials")).toBe("true");

      const badRes = await fetch(`${base}/api/health`, {
        headers: { Origin: "https://evil.example.com" },
      });
      expect(badRes.headers.get("access-control-allow-origin")).toBeNull();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("signs and verifies customer & admin HTTP-only session tokens and OTP hashes", async () => {
    const userToken = await signUserToken({
      id: "user_1",
      email: "member@coworkmysore.com",
      name: "Member",
    });
    const decodedUser = await verifyUserToken(userToken);
    expect(decodedUser).toEqual({
      id: "user_1",
      email: "member@coworkmysore.com",
      name: "Member",
    });

    const adminToken = await signAdminToken({
      id: "adm_1",
      email: "owner@coworkmysore.com",
      name: "Owner",
      role: "OWNER",
    });
    const decodedAdmin = await verifyAdminToken(adminToken);
    expect(decodedAdmin?.role).toBe("OWNER");

    const otp1 = hashOtp("USER@Example.com", "123456");
    const otp2 = hashOtp("user@example.com", "123456");
    expect(otp1).toBe(otp2);
  });

  it("returns 401 when webhook signature is invalid with raw JSON body", async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "wh_secret_test";
    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };

    try {
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/webhooks/razorpay`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": "invalid_sig",
        },
        body: JSON.stringify({ event: "payment.captured" }),
      });
      expect(res.status).toBe(401);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe("Pricing, Refunds, Signatures & PDF", () => {
  it("computes booking pricing, refunds, HMAC signatures, and valid PDF output", () => {
    const price = calculateBookingPrice({
      space: {
        type: "MEETING_ROOM",
        hourlyRatePaise: 20000,
        halfDayRatePaise: 80000,
        fullDayRatePaise: 240000,
        peakMultiplier: 1,
        peakStartHour: 10,
        peakEndHour: 18,
      },
      startTime: "10:00",
      endTime: "12:00",
      durationType: "HOURLY",
      seats: 1,
      addons: [],
    });
    expect(price.totalAmountPaise).toBe(40000);
    expect(splitTaxFreeAmount(40000).baseAmountPaise).toBe(40000);

    expect(
      calculateRefundAmount({
        totalPaidPaise: 100000,
        hoursUntilStart: 30,
        policy: DEFAULT_CANCELLATION_POLICY,
      }).refundPaise
    ).toBe(100000);

    process.env.RAZORPAY_KEY_SECRET = "rzp_secret_test";
    const sig = crypto
      .createHmac("sha256", "rzp_secret_test")
      .update("order_1|pay_1")
      .digest("hex");
    expect(
      verifyRazorpayPaymentSignature({
        orderId: "order_1",
        paymentId: "pay_1",
        signature: sig,
      })
    ).toBe(true);

    process.env.RAZORPAY_WEBHOOK_SECRET = "wh_secret_test";
    const body = '{"event":"payment.captured"}';
    const whSig = crypto
      .createHmac("sha256", "wh_secret_test")
      .update(body)
      .digest("hex");
    expect(verifyRazorpayWebhookSignature(body, whSig)).toBe(true);

    const pdf = generateInvoicePdfBuffer({
      invoiceNumber: "INV-CWM-TEST",
      issuedAt: new Date(),
      customerName: "Test User",
      customerEmail: "test@example.com",
      lineItems: [{ description: "Meeting Room", qty: 1, amountPaise: 40000 }],
      totalPaise: 40000,
      referenceCode: "CWM-TEST",
    });
    expect(Buffer.from(pdf.slice(0, 4)).toString("utf8")).toBe("%PDF");
  });
});

describe("WhatsApp Disable, 10-Digit Mobile Validation & SMTP Booking Emails", () => {
  it("enforces compulsory 10-digit mobile number in createBookingOrderSchema", () => {
    const valid = createBookingOrderSchema.safeParse({
      spaceSlug: "executive-meeting-room",
      bookingDate: "2026-12-30",
      startTime: "10:00",
      endTime: "12:00",
      durationType: "HOURLY",
      seats: 1,
      customerName: "Aarav Rao",
      customerEmail: "aarav@example.com",
      customerPhone: "9845540209",
    });
    expect(valid.success).toBe(true);

    for (const badPhone of ["", "98455", "+919845540209", "98455 40209"]) {
      const invalid = createBookingOrderSchema.safeParse({
        spaceSlug: "executive-meeting-room",
        bookingDate: "2026-12-30",
        startTime: "10:00",
        endTime: "12:00",
        durationType: "HOURLY",
        seats: 1,
        customerName: "Aarav Rao",
        customerEmail: "aarav@example.com",
        customerPhone: badPhone,
      });
      expect(invalid.success).toBe(false);
    }
  });

  it("disables WhatsApp sending without removing integration code", async () => {
    process.env.ENABLE_WHATSAPP = "false";

    await expect(
      sendBookingWhatsAppNotificationOnce("PAYMENT_RECEIVED", {
        bookingId: "bk_1",
        bookingCode: "CWM-TEST1",
        customerName: "Aarav Rao",
        customerPhone: "9845540209",
        whatsappOptIn: true,
        spaceName: "Executive Meeting Room",
        bookingDate: "2026-12-30",
        startTime: "10:00",
        endTime: "12:00",
        durationType: "HOURLY",
        totalAmountPaise: 100000,
      })
    ).resolves.toBeUndefined();

    const cloudRes = await sendBookingConfirmationWhatsApp({
      bookingCode: "CWM-TEST1",
      spaceName: "Executive Meeting Room",
      bookingDate: "2026-12-30",
      startTime: "10:00",
      endTime: "12:00",
      customerName: "Aarav Rao",
      customerPhone: "9845540209",
      totalAmountPaise: 100000,
    });
    expect(cloudRes.sent).toBe(false);
  });

  it("sends customer call-to-confirm email and owner notification email, and never fails booking on SMTP error", async () => {
    process.env.OWNER_EMAIL = "coworkmysore@gmail.com";
    const spy = vi
      .spyOn(smtpEmail, "sendEmail")
      .mockResolvedValue({ messageId: "msg_test" });

    const details = {
      bookingCode: "CWM-TEST2",
      customerName: "Aarav Rao",
      customerEmail: "aarav@example.com",
      customerPhone: "9845540209",
      spaceName: "Executive Meeting Room",
      bookingDate: "2026-12-30",
      startTime: "10:00",
      endTime: "12:00",
      durationType: "HOURLY" as const,
      totalAmountPaise: 100000,
      invoiceNumber: "INV-CWM-100",
      paymentId: "pay_123",
    };

    await sendBookingPaymentReceivedEmail(details);
    await sendOwnerBookingNotificationEmail(details);

    expect(spy).toHaveBeenCalledTimes(2);
    const [customerPayload] = spy.mock.calls[0];
    expect(customerPayload.to).toBe("aarav@example.com");
    expect(customerPayload.text).toContain(
      "Booking received. Please call us on 9845540209 to confirm"
    );
    expect(customerPayload.html).toContain('href="tel:+919845540209"');

    const [ownerPayload] = spy.mock.calls[1];
    expect(ownerPayload.to).toBe("coworkmysore@gmail.com");
    expect(ownerPayload.text).toContain("Aarav Rao");
    expect(ownerPayload.text).toContain("9845540209");
    expect(ownerPayload.text).toContain("Executive Meeting Room");
    expect(ownerPayload.text).toContain("Wed, 30 Dec, 2026");
    expect(ownerPayload.text).toContain("10:00 AM-12:00 PM IST");

    spy.mockRejectedValue(
      new smtpEmail.SmtpEmailError("SMTP_UNAVAILABLE", "SMTP down")
    );
    await expect(sendBookingPaymentReceivedEmail(details)).resolves.toBeUndefined();
    await expect(sendOwnerBookingNotificationEmail(details)).resolves.toBeUndefined();

    spy.mockRestore();
  });
});

describe("Availability Overlap, Capacity, Hold Release & Conflict Checks", () => {
  it("blocks overlapping meeting room hours, counts desk seats remaining, and frees cancelled/failed/expired slots", async () => {
    const futureDate = addDaysToDateString(getIstTodayString(), 3);
    const meetingRoom = {
      id: "sp_meeting",
      slug: "executive-meeting-room",
      name: "Executive 7-Seater Meeting Room",
      nameKn: "",
      type: "MEETING_ROOM" as const,
      tagline: "",
      taglineKn: "",
      description: "",
      descriptionKn: "",
      capacity: 7,
      hourlyRatePaise: 20000,
      halfDayRatePaise: 80000,
      fullDayRatePaise: 240000,
      peakMultiplier: 1,
      peakStartHour: 10,
      peakEndHour: 18,
      openHour: 9,
      closeHour: 21,
      amenities: [],
      rules: [],
      images: [],
      isActive: true,
      sortOrder: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const hotDesk = {
      ...meetingRoom,
      id: "sp_hotdesk",
      slug: "coworking-hall-desk",
      name: "Hot Desk",
      type: "COWORKING_HALL" as const,
      capacity: 14,
      hourlyRatePaise: 10000,
    };

    const updateManySpy = vi
      .spyOn(prisma.booking, "updateMany")
      .mockResolvedValue({ count: 0 });
    const settingSpy = vi
      .spyOn(prisma.siteSetting, "findUnique")
      .mockResolvedValue({
        key: "working_hours",
        valueJson: { openHour: 9, closeHour: 21, holidays: [] },
        updatedAt: new Date(),
      });
    const blockedSpy = vi
      .spyOn(prisma.blockedSlot, "findMany")
      .mockResolvedValue([]);

    // Active 12:00-14:00 booking on meeting room + expired HOLD that must not block 14:00-15:00
    const bookingFindSpy = vi
      .spyOn(prisma.booking, "findMany")
      .mockResolvedValueOnce([
        {
          startTime: "12:00",
          endTime: "14:00",
          seats: 1,
          status: "CONFIRMED",
          holdExpiresAt: null,
        } as never,
        {
          startTime: "14:00",
          endTime: "15:00",
          seats: 1,
          status: "HOLD",
          holdExpiresAt: new Date(Date.now() - 60_000),
        } as never,
      ]);

    const dayRes = await getDayAvailability({
      space: meetingRoom,
      date: futureDate,
    });
    const slot12 = dayRes.slots.find((s) => s.time === "12:00");
    const slot13 = dayRes.slots.find((s) => s.time === "13:00");
    const slot14 = dayRes.slots.find((s) => s.time === "14:00");
    expect(slot12?.available).toBe(false);
    expect(slot13?.available).toBe(false);
    expect(slot14?.available).toBe(true);

    // Transaction recheck: 13:00-15:00 overlaps 12:00-14:00 -> friendly conflict error
    const txMock = {
      booking: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn().mockResolvedValue([
          {
            startTime: "12:00",
            endTime: "14:00",
            seats: 1,
            status: "CONFIRMED",
            holdExpiresAt: null,
          },
        ]),
      },
      blockedSlot: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as Parameters<typeof assertRangeAvailableTx>[0];

    await expect(
      assertRangeAvailableTx(txMock, {
        space: meetingRoom,
        bookingDate: futureDate,
        startTime: "13:00",
        endTime: "15:00",
        seats: 1,
      })
    ).rejects.toThrow(SLOT_CONFLICT_MESSAGE);

    // 14:00-15:00 is free after 12:00-14:00
    await expect(
      assertRangeAvailableTx(txMock, {
        space: meetingRoom,
        bookingDate: futureDate,
        startTime: "14:00",
        endTime: "15:00",
        seats: 1,
      })
    ).resolves.toBeUndefined();

    // Hot desk seat capacity: 4 seats booked -> 10 seats left; 14 seats booked -> Not available
    bookingFindSpy.mockResolvedValueOnce([
      {
        startTime: "10:00",
        endTime: "12:00",
        seats: 4,
        status: "CONFIRMED",
        holdExpiresAt: null,
      } as never,
      {
        startTime: "15:00",
        endTime: "16:00",
        seats: 14,
        status: "PENDING_APPROVAL",
        holdExpiresAt: null,
      } as never,
    ]);

    const deskRes = await getDayAvailability({
      space: hotDesk,
      date: futureDate,
      requestedSeats: 1,
    });
    expect(deskRes.slots.find((s) => s.time === "10:00")?.remainingSeats).toBe(10);
    expect(deskRes.slots.find((s) => s.time === "10:00")?.available).toBe(true);
    expect(deskRes.slots.find((s) => s.time === "15:00")?.remainingSeats).toBe(0);
    expect(deskRes.slots.find((s) => s.time === "15:00")?.available).toBe(false);

    // Exceeding seat capacity throws SlotConflictError
    const txDeskMock = {
      booking: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn().mockResolvedValue([
          {
            startTime: "15:00",
            endTime: "16:00",
            seats: 14,
            status: "CONFIRMED",
            holdExpiresAt: null,
          },
        ]),
      },
      blockedSlot: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as Parameters<typeof assertRangeAvailableTx>[0];

    await expect(
      assertRangeAvailableTx(txDeskMock, {
        space: hotDesk,
        bookingDate: futureDate,
        startTime: "15:00",
        endTime: "16:00",
        seats: 1,
      })
    ).rejects.toBeInstanceOf(SlotConflictError);

    updateManySpy.mockRestore();
    settingSpy.mockRestore();
    blockedSpy.mockRestore();
    bookingFindSpy.mockRestore();
  });
});
