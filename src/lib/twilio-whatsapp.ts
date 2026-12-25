import "server-only";
import twilio from "twilio";

export class TwilioWhatsAppError extends Error {
  constructor(
    message: string,
    readonly kind: "CONFIGURATION" | "INVALID_ADDRESS" | "SEND_FAILED",
    readonly providerCode?: string | number,
    readonly providerStatus?: number,
    readonly providerMessage?: string
  ) {
    super(message);
    this.name = "TwilioWhatsAppError";
  }
}

interface SendWhatsAppTemplateParams {
  to?: string;
  contentSid?: string;
  contentVariables?: Record<string, string>;
}

type SendWhatsAppMessageParams =
  | { kind: "text"; body: string }
  | ({ kind: "template" } & SendWhatsAppTemplateParams);

const accountSidPattern = /^AC[a-fA-F0-9]{32}$/;
const contentSidPattern = /^HX[a-fA-F0-9]{32}$/;
const phonePattern = /^\+[1-9]\d{7,14}$/;

function normalizeWhatsAppAddress(value: string | undefined): string | null {
  let phone =
    value?.trim().replace(/^whatsapp:/i, "").replace(/[\s()-]/g, "") || "";
  if (/^\d{10}$/.test(phone)) phone = `+91${phone}`;
  else if (/^0\d{10}$/.test(phone)) phone = `+91${phone.slice(1)}`;
  else if (/^91\d{10}$/.test(phone)) phone = `+${phone}`;
  return phone && phonePattern.test(phone) ? `whatsapp:${phone}` : null;
}

function requireContentSid(contentSid: string | undefined): string {
  if (!contentSid) {
    throw new TwilioWhatsAppError(
      "Twilio WhatsApp configuration is incomplete or invalid.",
      "CONFIGURATION"
    );
  }
  return contentSid;
}

function redactProviderMessage(message: string): string {
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  let redacted = message;
  if (authToken) {
    redacted = redacted.split(authToken).join("[redacted credential]");
  }
  redacted = redacted.replace(
    /\b(?:AC|SK|SM|MM|HX)[a-f0-9]{32}\b/gi,
    "[redacted SID]"
  );
  const phoneVariants = [
    process.env.TWILIO_WHATSAPP_FROM,
    process.env.TWILIO_WHATSAPP_TO,
  ]
    .filter((value): value is string => Boolean(value?.trim()))
    .flatMap((value) => {
      const phone = value.trim().replace(/^whatsapp:/i, "");
      const digits = phone.replace(/\D/g, "");
      return [value.trim(), phone, digits, `+${digits}`];
    })
    .filter((value) => value.length >= 8)
    .sort((a, b) => b.length - a.length);
  for (const phone of phoneVariants) {
    redacted = redacted.split(phone).join("[redacted phone]");
  }
  return redacted
    .replace(/whatsapp:\+?[0-9][0-9\s().-]{6,}[0-9]/gi, "whatsapp:[redacted]")
    .replace(/\+[1-9]\d{7,14}\b/g, "[redacted phone]");
}

export function getTwilioWhatsAppConfigurationDiagnostics(options?: {
  requireContentSid?: boolean;
  requireRecipient?: boolean;
  recipient?: string;
  contentSid?: string;
}): {
  missing: string[];
  invalid: string[];
};
export function getTwilioWhatsAppConfigurationDiagnostics(options: {
  requireContentSid?: boolean;
  requireRecipient?: boolean;
  recipient?: string;
  contentSid?: string;
} = {}): {
  missing: string[];
  invalid: string[];
} {
  const missing: string[] = [];
  const invalid: string[] = [];
  const requireContentSid = options.requireContentSid !== false;
  const requireRecipient = options.requireRecipient !== false;
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const contentSid =
    options.contentSid !== undefined
      ? options.contentSid.trim()
      : process.env.TWILIO_WHATSAPP_CONTENT_SID?.trim();

  if (!accountSid) missing.push("TWILIO_ACCOUNT_SID");
  else if (!accountSidPattern.test(accountSid)) {
    invalid.push("TWILIO_ACCOUNT_SID");
  }
  if (!authToken) missing.push("TWILIO_AUTH_TOKEN");
  if (requireContentSid) {
    if (!contentSid) missing.push("TWILIO_WHATSAPP_CONTENT_SID");
    else if (!contentSidPattern.test(contentSid)) {
      invalid.push("TWILIO_WHATSAPP_CONTENT_SID");
    }
  }

  const from = process.env.TWILIO_WHATSAPP_FROM;
  if (!from?.trim()) missing.push("TWILIO_WHATSAPP_FROM");
  else if (!normalizeWhatsAppAddress(from)) {
    invalid.push("TWILIO_WHATSAPP_FROM");
  }

  if (requireRecipient) {
    const recipient =
      options.recipient !== undefined
        ? options.recipient
        : process.env.TWILIO_WHATSAPP_TO;
    const recipientName =
      options.recipient !== undefined ? "recipient" : "TWILIO_WHATSAPP_TO";
    if (!recipient?.trim()) missing.push(recipientName);
    else if (!normalizeWhatsAppAddress(recipient)) {
      invalid.push(recipientName);
    }
  }

  return { missing, invalid };
}

async function sendWhatsAppMessage(
  params: SendWhatsAppMessageParams
): Promise<{ sid: string; status: string }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const contentSid =
    params.kind === "template"
      ? params.contentSid !== undefined
        ? params.contentSid.trim()
        : process.env.TWILIO_WHATSAPP_CONTENT_SID?.trim()
      : undefined;
  const from = normalizeWhatsAppAddress(process.env.TWILIO_WHATSAPP_FROM);
  const recipientValue =
    params.kind === "template" ? params.to : undefined;
  const to = normalizeWhatsAppAddress(
    recipientValue ?? process.env.TWILIO_WHATSAPP_TO
  );
  const isTemplate = params.kind === "template";
  const diagnostics = getTwilioWhatsAppConfigurationDiagnostics({
    requireContentSid: isTemplate,
    ...(recipientValue !== undefined ? { recipient: recipientValue } : {}),
    ...(params.kind === "template" && params.contentSid !== undefined
      ? { contentSid: params.contentSid }
      : {}),
  });

  if (diagnostics.missing.length > 0 || diagnostics.invalid.length > 0) {
    console.error("[Twilio WhatsApp configuration]", diagnostics);
    const invalidAddress = diagnostics.invalid.some(
      (field) =>
        field === "TWILIO_WHATSAPP_FROM" ||
        field === "TWILIO_WHATSAPP_TO" ||
        field === "recipient"
    );
    throw new TwilioWhatsAppError(
      "Twilio WhatsApp configuration is incomplete or invalid.",
      invalidAddress ? "INVALID_ADDRESS" : "CONFIGURATION"
    );
  }

  if (!accountSid || !authToken || !from || !to || (isTemplate && !contentSid)) {
    throw new TwilioWhatsAppError(
      "Twilio WhatsApp configuration is incomplete or invalid.",
      "CONFIGURATION"
    );
  }

  const messageOptions =
    params.kind === "template"
      ? {
          from,
          to,
          contentSid: requireContentSid(contentSid),
          ...(params.contentVariables
            ? { contentVariables: JSON.stringify(params.contentVariables) }
            : {}),
        }
      : { from, to, body: params.body };

  try {
    const client = twilio(accountSid, authToken);
    // Temporary diagnostic: log keys only, never message or address values.
    console.info(
      "[Twilio WhatsApp messages.create parameter names]",
      Object.keys(messageOptions).sort()
    );
    const message = await client.messages.create(messageOptions);

    return { sid: message.sid, status: message.status };
  } catch (error) {
    const providerCode =
      typeof error === "object" && error !== null && "code" in error
        ? typeof error.code === "string" || typeof error.code === "number"
          ? error.code
          : String(error.code)
        : undefined;
    const providerStatus =
      typeof error === "object" && error !== null && "status" in error &&
      typeof error.status === "number"
        ? error.status
        : undefined;
    const providerMessage =
      error instanceof Error ? redactProviderMessage(error.message) : undefined;

    console.error("[Twilio WhatsApp send failed]", {
      code: providerCode,
      status: providerStatus,
      message: providerMessage,
    });
    throw new TwilioWhatsAppError(
      "Twilio could not send the WhatsApp message.",
      "SEND_FAILED",
      providerCode,
      providerStatus,
      providerMessage
    );
  }
}

export async function sendWhatsAppText(
  body: string
): Promise<{ sid: string; status: string }> {
  if (!body.trim()) {
    throw new TwilioWhatsAppError(
      "WhatsApp message text must not be empty.",
      "CONFIGURATION"
    );
  }
  return sendWhatsAppMessage({ kind: "text", body });
}

export async function sendWhatsAppTemplate(
  params: SendWhatsAppTemplateParams = {}
): Promise<{ sid: string; status: string }> {
  return sendWhatsAppMessage({ kind: "template", ...params });
}
