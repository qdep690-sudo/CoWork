import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { profileUpdateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const email = session.user.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, phone: true, company: true },
    });

    const [bookings, subscriptions] = await Promise.all([
      prisma.booking.findMany({
        where: {
          OR: [{ customerEmail: email }, ...(user ? [{ userId: user.id }] : [])],
          status: { not: "EXPIRED" },
        },
        include: {
          space: true,
          invoice: true,
          review: true,
        },
        orderBy: [{ bookingDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.planSubscription.findMany({
        where: {
          OR: [{ customerEmail: email }, ...(user ? [{ userId: user.id }] : [])],
        },
        include: {
          plan: true,
          invoice: true,
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({ user, bookings, subscriptions });
  } catch (err) {
    console.error("GET /api/account error:", err);
    return NextResponse.json(
      { error: "Failed to load account" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile data" },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { email: session.user.email.toLowerCase() },
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone || null,
        company: parsed.data.company || null,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("PATCH /api/account error:", err);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
