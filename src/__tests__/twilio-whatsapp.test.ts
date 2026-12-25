import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createMessage: vi.fn(),
}));

vi.mock("twilio", () => ({
  default: vi.fn(() => ({
    messages: { create: mocks.createMessage },
  })),
}));
vi.mock("server-only", () => ({}));

import {
  getTwilioWhatsAppConfigurationDiagnostics,
  sendWhatsAppText,
  sendWhatsAppTemplate,
} from "../lib/twilio-whatsapp";

const mockContentSid = `HX${"a".repeat(32)}`;

const envKeys = [
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_WHATSAPP_FROM",
  "TWILIO_WHATSAPP_TO",
  "TWILIO_WHATSAPP_CONTENT_SID",
] as const;

const originalEnv = Object.fromEntries(
  envKeys.map((key) => [key, process.env[key]])
);

beforeEach(() => {
  process.env.TWILIO_ACCOUNT_SID = `AC${"a".repeat(32)}`;
  process.env.TWILIO_AUTH_TOKEN = "test-auth-token";
  process.env.TWILIO_WHATSAPP_FROM = "whatsapp:+14155238886";
  process.env.TWILIO_WHATSAPP_TO = "+14155550123";
  process.env.TWILIO_WHATSAPP_CONTENT_SID = mockContentSid;
  mocks.createMessage.mockReset().mockResolvedValue({
    sid: "SMtest",
    status: "queued",
  });
});

afterEach(() => {
  for (const key of envKeys) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.restoreAllMocks();
});

describe("Twilio WhatsApp service", () => {
  it("sends a template to the configured Sandbox recipient", async () => {
    const result = await sendWhatsAppTemplate({
      contentVariables: { "1": "18 December 2026", "2": "3:15 PM IST" },
    });

    expect(result).toEqual({ sid: "SMtest", status: "queued" });
    expect(mocks.createMessage).toHaveBeenCalledWith({
      from: "whatsapp:+14155238886",
      to: "whatsapp:+14155550123",
      contentSid: mockContentSid,
      contentVariables: JSON.stringify({
        "1": "18 December 2026",
        "2": "3:15 PM IST",
      }),
    });
  });

  it("sends plain text without requiring a Content SID", async () => {
    delete process.env.TWILIO_WHATSAPP_CONTENT_SID;
    const body =
      "Hello! This is a test WhatsApp notification from CoWorkMysore. Your notification integration is working successfully.";
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => undefined);

    const result = await sendWhatsAppText(body);

    expect(result).toEqual({ sid: "SMtest", status: "queued" });
    expect(mocks.createMessage).toHaveBeenCalledWith({
      from: "whatsapp:+14155238886",
      to: "whatsapp:+14155550123",
      body,
    });
    expect(infoSpy).toHaveBeenCalledWith(
      "[Twilio WhatsApp messages.create parameter names]",
      ["body", "from", "to"]
    );
  });

  it("sends approved templates to an explicit customer recipient", async () => {
    const result = await sendWhatsAppTemplate({
      to: "98455 40209",
      contentSid: mockContentSid,
      contentVariables: { "1": "Customer" },
    });

    expect(result).toEqual({ sid: "SMtest", status: "queued" });
    expect(mocks.createMessage).toHaveBeenCalledWith({
      from: "whatsapp:+14155238886",
      to: "whatsapp:+919845540209",
      contentSid: mockContentSid,
      contentVariables: JSON.stringify({ "1": "Customer" }),
    });
  });

  it("rejects missing credentials without calling Twilio", async () => {
    delete process.env.TWILIO_AUTH_TOKEN;

    await expect(sendWhatsAppTemplate()).rejects.toMatchObject({
      kind: "CONFIGURATION",
    });
    expect(mocks.createMessage).not.toHaveBeenCalled();
  });

  it("reports missing configuration names without exposing secret values", () => {
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_WHATSAPP_FROM;
    delete process.env.TWILIO_WHATSAPP_TO;
    delete process.env.TWILIO_WHATSAPP_CONTENT_SID;

    const diagnostics = getTwilioWhatsAppConfigurationDiagnostics();
    expect(diagnostics).toEqual({
      missing: [
        "TWILIO_ACCOUNT_SID",
        "TWILIO_AUTH_TOKEN",
        "TWILIO_WHATSAPP_CONTENT_SID",
        "TWILIO_WHATSAPP_FROM",
        "TWILIO_WHATSAPP_TO",
      ],
      invalid: [],
    });
    expect(JSON.stringify(diagnostics)).not.toContain("test-auth-token");
  });

  it("reports an invalid Content SID by name only", () => {
    process.env.TWILIO_WHATSAPP_CONTENT_SID = "not-a-content-sid";

    expect(getTwilioWhatsAppConfigurationDiagnostics()).toEqual({
      missing: [],
      invalid: ["TWILIO_WHATSAPP_CONTENT_SID"],
    });
  });

  it("omits the Content SID from plain-text configuration diagnostics", () => {
    delete process.env.TWILIO_WHATSAPP_CONTENT_SID;

    expect(
      getTwilioWhatsAppConfigurationDiagnostics({ requireContentSid: false })
    ).toEqual({ missing: [], invalid: [] });
  });

  it("rejects malformed WhatsApp addresses before calling Twilio", async () => {
    process.env.TWILIO_WHATSAPP_TO = "not-a-phone-number";

    await expect(sendWhatsAppTemplate()).rejects.toMatchObject({
      kind: "INVALID_ADDRESS",
    });
    expect(mocks.createMessage).not.toHaveBeenCalled();
  });

  it("does not include Twilio error details in its public error message", async () => {
    mocks.createMessage.mockRejectedValueOnce(
      new Error("sensitive provider response")
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(sendWhatsAppTemplate()).rejects.toMatchObject({
      kind: "SEND_FAILED",
      message: "Twilio could not send the WhatsApp message.",
    });
  });

  it("preserves the Twilio error code for API responses", async () => {
    const error = Object.assign(
      new Error(
        "failed for whatsapp:+14155550123 using AC00000000000000000000000000000000"
      ),
      { code: 21655 }
    );
    mocks.createMessage.mockRejectedValueOnce(error);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);

    await expect(sendWhatsAppText("test")).rejects.toMatchObject({
      kind: "SEND_FAILED",
      providerCode: 21655,
      providerMessage:
        "failed for whatsapp:[redacted phone] using [redacted SID]",
    });
    expect(errorSpy).toHaveBeenCalledWith(
      "[Twilio WhatsApp send failed]",
      expect.objectContaining({
        message: "failed for whatsapp:[redacted phone] using [redacted SID]",
      })
    );
  });
});
