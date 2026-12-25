import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { reviewSchema } from "@/lib/validation";

export async function GET() {
  try {
    const reviews = await prisma.review.findMany({
      where: { isPublished: true },
      orderBy: { createdAt: "desc" },
      take: 12,
    });
    return NextResponse.json({ reviews });
  } catch (err) {
    console.error("GET /api/reviews error:", err);
    return NextResponse.json(
      { error: "Failed to load reviews" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid review" },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { bookingCode: parsed.data.bookingCode },
      include: { review: true },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }
    if (
      booking.customerEmail.toLowerCase() !== session.user.email.toLowerCase()
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!["CONFIRMED", "COMPLETED"].includes(booking.status)) {
      return NextResponse.json(
        { error: "Only confirmed or completed bookings can be reviewed." },
        { status: 400 }
      );
    }
    if (booking.review) {
      return NextResponse.json(
        { error: "Review already submitted for this booking." },
        { status: 400 }
      );
    }

    const review = await prisma.review.create({
      data: {
        bookingId: booking.id,
        userId: booking.userId,
        authorName: booking.customerName,
        authorRole: parsed.data.authorRole || booking.customerCompany || "Member",
        rating: parsed.data.rating,
        comment: parsed.data.comment,
        isPublished: true,
      },
    });

    return NextResponse.json({ ok: true, review });
  } catch (err) {
    console.error("POST /api/reviews error:", err);
    return NextResponse.json(
      { error: "Failed to submit review" },
      { status: 500 }
    );
  }
}
