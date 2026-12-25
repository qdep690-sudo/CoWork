import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { contactFormSchema } from "@/lib/validation";
import { sendOwnerLeadAlert } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getIstTodayString } from "@/lib/time";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`contact:${ip}`, 8, 60 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many messages. Please call +91 98455 40209." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = contactFormSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid contact form" },
        { status: 400 }
      );
    }

    const lead = await prisma.tourRequest.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        preferredDate: getIstTodayString(),
        preferredTime: "Contact Form",
        interestType: "GENERAL",
        message: `[${parsed.data.subject}] ${parsed.data.message}`,
        status: "NEW",
      },
    });

    await sendOwnerLeadAlert({
      kind: "Contact Inquiry",
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      details: `Subject: ${parsed.data.subject}\n\n${parsed.data.message}`,
    });

    return NextResponse.json({ ok: true, id: lead.id });
  } catch (err) {
    console.error("POST /api/contact error:", err);
    return NextResponse.json(
      { error: "Failed to submit contact inquiry" },
      { status: 500 }
    );
  }
}
