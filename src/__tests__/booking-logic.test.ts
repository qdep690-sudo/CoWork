import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  calculateBookingPrice,
  calculateRefundAmount,
  computeCouponDiscount,
  splitTaxFreeAmount,
} from "../lib/pricing";
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../lib/razorpay";
import { getAvailableSlotRanges, intervalsOverlap } from "../lib/time";
import { generateInvoicePdfBuffer } from "../lib/invoice-pdf";
import { DEFAULT_CANCELLATION_POLICY } from "../lib/constants";

describe("CoWorkMysore pricing", () => {
  const meetingRoom = {
    type: "MEETING_ROOM" as const,
    hourlyRatePaise: 50000, // Rs. 500/hr
    halfDayRatePaise: 180000, // Rs. 1,800
    fullDayRatePaise: 320000, // Rs. 3,200
    peakMultiplier: 1.0,
    peakStartHour: 10,
    peakEndHour: 18,
  };

  it("keeps the displayed amount as the total without adding tax", () => {
    const split = splitTaxFreeAmount(50000);
    expect(split.baseAmountPaise).toBe(50000);
    expect(split.gstAmountPaise).toBe(0);
    expect(split.cgstPaise + split.sgstPaise).toBe(0);
  });

  it("computes hourly booking with addons, recurring weeks, and percent coupon", () => {
    const breakdown = calculateBookingPrice({
      space: meetingRoom,
      startTime: "10:00",
      endTime: "12:00",
      durationType: "HOURLY",
      seats: 1,
      addons: [{ slug: "tea-coffee", name: "Tea", pricePaise: 15000, qty: 1 }],
      coupon: {
        code: "MYSURU10",
        discountType: "PERCENT",
        discountValue: 10,
        minOrderPaise: 40000,
        maxDiscountPaise: 50000,
      },
      occurrences: 2,
    });

    // 2 hrs * 500 = 1000 + 150 addon = 1150 per occurrence * 2 = 2300 (230000 paise)
    expect(breakdown.grossTotalPaise).toBe(230000);
    // 10% of 2300 = 230 (23000 paise)
    expect(breakdown.discountPaise).toBe(23000);
    expect(breakdown.totalAmountPaise).toBe(207000);
    expect(breakdown.baseAmountPaise).toBe(207000);
    expect(breakdown.gstAmountPaise).toBe(0);
  });

  it("enforces coupon minimum order & flat caps", () => {
    const discTooSmall = computeCouponDiscount(50000, {
      code: "FIRST200",
      discountType: "FLAT",
      discountValue: 20000,
      minOrderPaise: 100000,
      maxDiscountPaise: null,
    });
    expect(discTooSmall).toBe(0);

    const discOk = computeCouponDiscount(120000, {
      code: "FIRST200",
      discountType: "FLAT",
      discountValue: 20000,
      minOrderPaise: 100000,
      maxDiscountPaise: null,
    });
    expect(discOk).toBe(20000);
  });
});

describe("Cancellation Policy & Refund Tiers", () => {
  it("gives 100% refund for >= 24h, 50% for 4-24h, and 0% within 4h", () => {
    expect(
      calculateRefundAmount({
        totalPaidPaise: 100000,
        hoursUntilStart: 25,
        policy: DEFAULT_CANCELLATION_POLICY,
      }).refundPaise
    ).toBe(100000);

    expect(
      calculateRefundAmount({
        totalPaidPaise: 100000,
        hoursUntilStart: 12,
        policy: DEFAULT_CANCELLATION_POLICY,
      }).refundPaise
    ).toBe(50000);

    expect(
      calculateRefundAmount({
        totalPaidPaise: 100000,
        hoursUntilStart: 2,
        policy: DEFAULT_CANCELLATION_POLICY,
      }).refundPaise
    ).toBe(0);
  });
});

describe("Slot Overlap & Razorpay Signature Security", () => {
  it("only returns continuous hourly ranges whose slots are all available", () => {
    const slots = [
      { time: "09:00", endTime: "10:00", available: true },
      { time: "10:00", endTime: "11:00", available: true },
      { time: "11:00", endTime: "12:00", available: false },
      { time: "12:00", endTime: "13:00", available: true },
    ];

    expect(getAvailableSlotRanges(slots, 2)).toEqual([
      { startTime: "09:00", endTime: "11:00" },
    ]);
  });

  it("detects overlapping and adjacent intervals properly", () => {
    expect(intervalsOverlap("10:00", "12:00", "11:00", "13:00")).toBe(true);
    expect(intervalsOverlap("10:00", "12:00", "12:00", "14:00")).toBe(false);
  });

  it("verifies valid Razorpay payment and webhook HMAC signatures", () => {
    process.env.RAZORPAY_KEY_SECRET = "test_secret_key_123";
    process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret_456";

    const orderId = "order_Test123";
    const paymentId = "pay_Test456";
    const sig = crypto
      .createHmac("sha256", "test_secret_key_123")
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      verifyRazorpayPaymentSignature({ orderId, paymentId, signature: sig })
    ).toBe(true);
    expect(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: "0".repeat(sig.length),
      })
    ).toBe(false);

    const rawWebhook = JSON.stringify({ event: "payment.captured" });
    const whSig = crypto
      .createHmac("sha256", "test_webhook_secret_456")
      .update(rawWebhook)
      .digest("hex");

    expect(verifyRazorpayWebhookSignature(rawWebhook, whSig)).toBe(true);
    expect(verifyRazorpayWebhookSignature(rawWebhook, "bad")).toBe(false);
  });

  it("generates a payment receipt PDF buffer", () => {
    const pdf = generateInvoicePdfBuffer({
      invoiceNumber: "INV-CWM-261217-TEST",
      issuedAt: new Date("2026-12-17T07:00:00Z"),
      customerName: "Raghavendra Kulkarni",
      customerEmail: "raghav@example.com",
      customerPhone: "+91 98455 40209",
      customerCompany: "Mysuru Tech Studio",
      lineItems: [
        {
          description: "Executive 7-Seater Meeting Room (10:00-12:00)",
          qty: 1,
          amountPaise: 100000,
        },
      ],
      totalPaise: 100000,
      referenceCode: "CWM-261217-ABCD",
    });

    const header = Buffer.from(pdf.slice(0, 4)).toString("utf8");
    expect(header).toBe("%PDF");
    expect(pdf.byteLength).toBeGreaterThan(1000);
  });
});
