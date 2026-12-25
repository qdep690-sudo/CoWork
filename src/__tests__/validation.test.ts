import { describe, expect, it } from "vitest";
import { createBookingOrderSchema } from "../lib/validation";

const bookingPayload = {
  spaceSlug: "executive-meeting-room",
  bookingDate: "2026-12-20",
  startTime: "10:00",
  endTime: "12:00",
  durationType: "HOURLY",
  customerName: "Test Customer",
  customerEmail: "customer@example.com",
  customerPhone: "9845555555",
};

describe("booking WhatsApp opt-in validation", () => {
  it("defaults to opted out when an existing client omits the field", () => {
    const parsed = createBookingOrderSchema.parse(bookingPayload);

    expect(parsed.whatsappOptIn).toBe(false);
  });

  it("preserves an explicit customer opt-in", () => {
    const parsed = createBookingOrderSchema.parse({
      ...bookingPayload,
      whatsappOptIn: true,
    });

    expect(parsed.whatsappOptIn).toBe(true);
  });
});
