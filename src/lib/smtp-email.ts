import "server-only";
import nodemailer from "nodemailer";

type SmtpEmailErrorCode = "CONFIGURATION" | "INVALID_EMAIL" | "SEND_FAILED";

export class SmtpEmailError extends Error {
  constructor(
    message: string,
    readonly code: SmtpEmailErrorCode
  ) {
    super(message);
    this.name = "SmtpEmailError";
  }
}

interface SendEmailParams {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const portValue = process.env.SMTP_PORT?.trim();
  const port = Number(portValue);
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.EMAIL_FROM?.trim();

  if (
    !host ||
    !portValue ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !user ||
    !password ||
    !from
  ) {
    throw new SmtpEmailError(
      "SMTP configuration is incomplete or invalid.",
      "CONFIGURATION"
    );
  }

  return { host, port, user, password, from };
}

export async function sendEmail(params: SendEmailParams): Promise<{
  messageId: string;
}> {
  const hasRecipient = Array.isArray(params.to)
    ? params.to.length > 0 && params.to.every((recipient) => recipient.trim())
    : params.to.trim().length > 0;
  if (
    !hasRecipient ||
    !params.subject.trim() ||
    (!params.text?.trim() && !params.html?.trim())
  ) {
    throw new SmtpEmailError(
      "A recipient, subject, and message body are required.",
      "INVALID_EMAIL"
    );
  }

  const config = getSmtpConfig();
  let transporter: ReturnType<typeof nodemailer.createTransport> | undefined;
  try {
    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: {
        user: config.user,
        pass: config.password,
      },
    });
    const result = await transporter.sendMail({
      from: config.from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
      replyTo: params.replyTo,
    });
    return { messageId: result.messageId };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : "unknown";
    console.error("[SMTP send failed]", code);
    throw new SmtpEmailError("Email could not be sent.", "SEND_FAILED");
  } finally {
    transporter?.close();
  }
}
