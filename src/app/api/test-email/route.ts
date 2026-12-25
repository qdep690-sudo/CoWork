import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { sendEmail, SmtpEmailError } from "@/lib/smtp-email";

export const runtime = "nodejs";

export async function POST() {
  try {
    await requireAdminSession("OWNER");

    const recipient = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (!recipient) {
      return NextResponse.json(
        { error: "Test email is not configured." },
        { status: 503 }
      );
    }

    await sendEmail({
      to: recipient,
      subject: "CoWorkMysore SMTP test",
      text: "Your CoWorkMysore Gmail SMTP configuration is working.",
    });

    return NextResponse.json({
      success: true,
      message: "Test email sent to the configured admin address.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (error instanceof SmtpEmailError && error.code === "CONFIGURATION") {
      return NextResponse.json(
        { error: "SMTP configuration is incomplete or invalid." },
        { status: 503 }
      );
    }

    console.error(
      "POST /api/test-email failed:",
      error instanceof Error ? error.name : "Unknown error"
    );
    return NextResponse.json(
      { error: "Test email could not be sent. Check server logs." },
      { status: 502 }
    );
  }
}
