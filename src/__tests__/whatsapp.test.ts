import { afterEach, describe, expect, it, vi } from "vitest";
import { sendBookingConfirmationWhatsApp } from "../lib/whatsapp";

const originalWhatsAppEnv = {
  WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
  WHATSAPP_BOOKING_TEMPLATE_NAME:
    process.env.WHATSAPP_BOOKING_TEMPLATE_NAME,
  WHATSAPP_TEMPLATE_LANGUAGE: process.env.WHATSAPP_TEMPLATE_LANGUAGE,
  WHATSAPP_API_VERSION: process.env.WHATSAPP_API_VERSION,
};

afterEach(() => {
  for (const [key, value] of Object.entries(originalWhatsAppEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.restoreAllMocks();
});

describe("WhatsApp booking confirmations", () => {
  it("sends a template to a 10-digit Indian number in international format", async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "test-phone-id";
    process.env.WHATSAPP_BOOKING_TEMPLATE_NAME = "booking_confirmation";
    process.env.WHATSAPP_TEMPLATE_LANGUAGE = "en";
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));

    const result = await sendBookingConfirmationWhatsApp({
      bookingCode: "CWM-TEST",
      spaceName: "Meeting Room",
      bookingDate: "2026-12-20",
      startTime: "10:00",
      endTime: "12:00",
      customerName: "Test Customer",
      customerPhone: "98455 40209",
      totalAmountPaise: 100000,
    });

    expect(result.sent).toBe(true);
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(requestBody.to).toBe("919845540209");
    expect(requestBody.template.name).toBe("booking_confirmation");
    expect(requestBody.template.components[0].parameters).toHaveLength(7);
  });

  it("does not call the WhatsApp API when it is not configured", async () => {
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_BOOKING_TEMPLATE_NAME;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetchMock = vi.spyOn(globalThis, "fetch");

    const result = await sendBookingConfirmationWhatsApp({
      bookingCode: "CWM-TEST",
      spaceName: "Meeting Room",
      bookingDate: "2026-12-20",
      startTime: "10:00",
      endTime: "12:00",
      customerName: "Test Customer",
      customerPhone: "98455 40209",
      totalAmountPaise: 100000,
    });

    expect(result.sent).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
