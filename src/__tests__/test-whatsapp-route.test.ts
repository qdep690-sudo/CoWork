import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdminSession: vi.fn(),
  getDiagnostics: vi.fn(),
  sendWhatsAppText: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdminSession: mocks.requireAdminSession,
}));
vi.mock("@/lib/twilio-whatsapp", () => ({
  getTwilioWhatsAppConfigurationDiagnostics: mocks.getDiagnostics,
  sendWhatsAppText: mocks.sendWhatsAppText,
  TwilioWhatsAppError: class extends Error {
    constructor(
      message: string,
      readonly kind: string,
      readonly providerCode?: string | number,
      readonly providerStatus?: number
    ) {
      super(message);
    }
  },
}));

import { POST } from "../app/api/test-whatsapp/route";
import { TwilioWhatsAppError } from "../lib/twilio-whatsapp";

beforeEach(() => {
  mocks.requireAdminSession.mockReset().mockResolvedValue({ role: "OWNER" });
  mocks.getDiagnostics.mockReset().mockReturnValue({ missing: [], invalid: [] });
  mocks.sendWhatsAppText.mockReset().mockResolvedValue({
    sid: "SMtest",
    status: "queued",
  });
});

describe("owner-only Twilio WhatsApp test route", () => {
  it("sends the configured plain-text test without template configuration", async () => {
    const response = await POST();

    expect(mocks.requireAdminSession).toHaveBeenCalledWith("OWNER");
    expect(mocks.sendWhatsAppText).toHaveBeenCalledWith(
      "Hello! This is a test WhatsApp notification from CoWorkMysore. Your notification integration is working successfully."
    );
    expect(await response.json()).toEqual({
      success: true,
      sid: "SMtest",
      status: "queued",
    });
  });

  it("returns the Twilio code without exposing provider details", async () => {
    mocks.sendWhatsAppText.mockRejectedValueOnce(
      new TwilioWhatsAppError("private provider response", "SEND_FAILED", 21655)
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST();

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "Twilio could not send the test WhatsApp message.",
      twilioCode: 21655,
    });
  });

  it("returns safe missing-field diagnostics for the active text configuration", async () => {
    mocks.sendWhatsAppText.mockRejectedValueOnce(
      new TwilioWhatsAppError(
        "configuration incomplete",
        "CONFIGURATION"
      )
    );
    mocks.getDiagnostics.mockReturnValueOnce({
      missing: ["TWILIO_AUTH_TOKEN"],
      invalid: [],
    });

    const response = await POST();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Twilio WhatsApp configuration is incomplete or invalid.",
      missing: ["TWILIO_AUTH_TOKEN"],
      invalid: [],
    });
  });

  it("does not call Twilio unless the caller is an owner", async () => {
    mocks.requireAdminSession.mockRejectedValueOnce(new Error("UNAUTHORIZED"));

    const response = await POST();

    expect(response.status).toBe(401);
    expect(mocks.sendWhatsAppText).not.toHaveBeenCalled();
  });
});
