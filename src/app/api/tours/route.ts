import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tourRequestSchema } from "@/lib/validation";
import { sendOwnerLeadAlert } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`tour:${ip}`, 8, 60 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please call or WhatsApp +91 98455 40209." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = tourRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid tour request" },
        { status: 400 }
      );
    }

    const tour = await prisma.tourRequest.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        company: parsed.data.company || null,
        preferredDate: parsed.data.preferredDate,
        preferredTime: parsed.data.preferredTime,
        interestType: parsed.data.interestType,
        message: parsed.data.message || null,
        status: "NEW",
      },
    });

    await sendOwnerLeadAlert({
      kind: "Tour Request",
      name: tour.name,
      email: tour.email,
      phone: tour.phone,
      details: `Preferred Date: ${tour.preferredDate}\nPreferred Time: ${tour.preferredTime}\nInterest: ${tour.interestType}\nCompany: ${tour.company || "-"}\nMessage: ${tour.message || "-"}`,
    });

    return NextResponse.json({ ok: true, id: tour.id });
  } catch (err) {
    console.error("POST /api/tours error:", err);
    return NextResponse.json(
      { error: "Failed to submit tour request" },
      { status: 500 }
    );
  }
}
