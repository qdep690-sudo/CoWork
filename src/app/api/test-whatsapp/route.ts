import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import {
  getTwilioWhatsAppConfigurationDiagnostics,
  sendWhatsAppText,
  TwilioWhatsAppError,
} from "@/lib/twilio-whatsapp";

export const runtime = "nodejs";

const testMessage =
  "Hello! This is a test WhatsApp notification from CoWorkMysore. Your notification integration is working successfully.";

export async function POST() {
  try {
    await requireAdminSession("OWNER");

    const message = await sendWhatsAppText(testMessage);

    return NextResponse.json({
      success: true,
      sid: message.sid,
      status: message.status,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (error instanceof TwilioWhatsAppError) {
      if (error.kind === "SEND_FAILED") {
        console.error("POST /api/test-whatsapp failed:", {
          code: error.providerCode,
          status: error.providerStatus,
        });
        return NextResponse.json(
          {
            error: "Twilio could not send the test WhatsApp message.",
            ...(error.providerCode
              ? { twilioCode: error.providerCode }
              : {}),
          },
          { status: 502 }
        );
      }

      return NextResponse.json(
        {
          error: "Twilio WhatsApp configuration is incomplete or invalid.",
          ...getTwilioWhatsAppConfigurationDiagnostics({
            requireContentSid: false,
          }),
        },
        { status: 503 }
      );
    }

    console.error(
      "POST /api/test-whatsapp failed:",
      error instanceof Error ? error.name : "Unknown error"
    );
    return NextResponse.json(
      { error: "Test WhatsApp message could not be sent." },
      { status: 500 }
    );
  }
}
