import { formatDateDisplay, formatTime12h } from "./time";
import { formatInr } from "./utils";

function normalizeWhatsAppNumber(phone: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  else if (digits.length === 11 && digits.startsWith("0")) {
    digits = `91${digits.slice(1)}`;
  }

  return /^\d{11,15}$/.test(digits) ? digits : null;
}

export async function sendBookingConfirmationWhatsApp(params: {
  bookingCode: string;
  spaceName: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerPhone: string;
  totalAmountPaise: number;
}): Promise<{ sent: boolean; error?: string }> {
  if (process.env.ENABLE_WHATSAPP !== "true") {
    return { sent: false, error: "WhatsApp sending is currently disabled" };
  }
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_BOOKING_TEMPLATE_NAME;

  if (!accessToken || !phoneNumberId || !templateName) {
    console.warn(
      "[WhatsApp skipped - Cloud API credentials or booking template missing]"
    );
    return { sent: false, error: "WhatsApp Cloud API is not configured" };
  }

  const recipient = normalizeWhatsAppNumber(params.customerPhone);
  if (!recipient) {
    console.error("[WhatsApp skipped - invalid customer phone number]");
    return { sent: false, error: "Customer phone number is invalid" };
  }

  const apiVersion = process.env.WHATSAPP_API_VERSION || "v22.0";
  const languageCode = process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en";
  const components = [
    params.customerName,
    params.bookingCode,
    params.spaceName,
    formatDateDisplay(params.bookingDate),
    formatTime12h(params.startTime),
    formatTime12h(params.endTime),
    formatInr(params.totalAmountPaise, true),
  ].map((text) => ({ type: "text", text }));

  try {
    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: recipient,
          type: "template",
          template: {
            name: templateName,
            language: { code: languageCode },
            components: [{ type: "body", parameters: components }],
          },
        }),
      }
    );

    if (!response.ok) {
      const error = await response.text();
      console.error("[WhatsApp Cloud API error]", response.status, error);
      return { sent: false, error: `WhatsApp API returned ${response.status}` };
    }

    return { sent: true };
  } catch (error) {
    console.error("[WhatsApp send exception]", error);
    return {
      sent: false,
      error: error instanceof Error ? error.message : "WhatsApp send failed",
    };
  }
}
