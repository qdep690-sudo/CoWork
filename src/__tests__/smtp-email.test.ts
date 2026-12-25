import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const sendMail = vi.fn();
  const close = vi.fn();
  const createTransport = vi.fn(() => ({ sendMail, close }));
  return { sendMail, close, createTransport };
});

vi.mock("server-only", () => ({}));
vi.mock("nodemailer", () => ({
  default: { createTransport: mocks.createTransport },
}));

import nodemailer from "nodemailer";
import { sendEmail } from "../lib/smtp-email";

const environmentKeys = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "EMAIL_FROM",
] as const;

const originalEnvironment = Object.fromEntries(
  environmentKeys.map((key) => [key, process.env[key]])
);

beforeEach(() => {
  process.env.SMTP_HOST = "smtp.gmail.com";
  process.env.SMTP_PORT = "465";
  process.env.SMTP_USER = "sender@example.com";
  process.env.SMTP_PASSWORD = "test-password";
  process.env.EMAIL_FROM = "CoWorkMysore <sender@example.com>";
  mocks.sendMail.mockReset().mockResolvedValue({ messageId: "test-message-id" });
  mocks.close.mockReset();
  vi.mocked(nodemailer.createTransport).mockClear();
});

afterEach(() => {
  for (const key of environmentKeys) {
    const value = originalEnvironment[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.restoreAllMocks();
});

describe("SMTP email service", () => {
  it("reads SMTP settings from the server environment and sends the message", async () => {
    await expect(
      sendEmail({
        to: "admin@example.com",
        subject: "SMTP test",
        text: "SMTP is configured.",
      })
    ).resolves.toEqual({ messageId: "test-message-id" });

    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: "sender@example.com", pass: "test-password" },
    });
    expect(mocks.sendMail).toHaveBeenCalledWith({
      from: "CoWorkMysore <sender@example.com>",
      to: "admin@example.com",
      subject: "SMTP test",
      text: "SMTP is configured.",
      html: undefined,
      replyTo: undefined,
    });
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it("returns a safe configuration error when SMTP settings are incomplete", async () => {
    delete process.env.SMTP_PASSWORD;

    await expect(
      sendEmail({
        to: "admin@example.com",
        subject: "SMTP test",
        text: "SMTP is configured.",
      })
    ).rejects.toMatchObject({
      code: "CONFIGURATION",
      message: "SMTP configuration is incomplete or invalid.",
    });
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });

  it("hides SMTP error details from callers and closes the transport", async () => {
    mocks.sendMail.mockRejectedValue(
      Object.assign(new Error("private SMTP response"), { code: "EAUTH" })
    );
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      sendEmail({
        to: "admin@example.com",
        subject: "SMTP test",
        text: "SMTP is configured.",
      })
    ).rejects.toMatchObject({
      code: "SEND_FAILED",
      message: "Email could not be sent.",
    });

    expect(consoleError).toHaveBeenCalledWith("[SMTP send failed]", "EAUTH");
    expect(mocks.close).toHaveBeenCalledOnce();
  });
});
