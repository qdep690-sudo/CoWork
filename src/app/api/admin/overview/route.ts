import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { getIstTodayString, timeToMinutes } from "@/lib/time";

export async function GET() {
  try {
    await requireAdminSession();
    const today = getIstTodayString();

    const [
      todaysBookings,
      totalConfirmedBookings,
      paidBookingsAgg,
      paidSubsAgg,
      newLeadsCount,
      recentBookings,
      spaces,
    ] = await Promise.all([
      prisma.booking.findMany({
        where: { bookingDate: today, status: { in: ["CONFIRMED", "COMPLETED"] } },
        include: { space: true },
      }),
      prisma.booking.count({
        where: { status: { in: ["CONFIRMED", "COMPLETED"] } },
      }),
      prisma.booking.aggregate({
        where: { paymentStatus: "PAID" },
        _sum: { totalAmountPaise: true },
      }),
      prisma.planSubscription.aggregate({
        where: { paymentStatus: "PAID" },
        _sum: { totalAmountPaise: true },
      }),
      prisma.tourRequest.count({ where: { status: "NEW" } }),
      prisma.booking.findMany({
        where: { status: { not: "EXPIRED" } },
        include: { space: true, invoice: true },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.space.findMany({ where: { isActive: true } }),
    ]);

    // Calculate today's occupancy across all active spaces (12 hours/day * seats or 1 room)
    const totalSlotCapacity = spaces.reduce((sum, s) => {
      const hours = Math.max(1, s.closeHour - s.openHour);
      return sum + (s.type === "MEETING_ROOM" ? hours : hours * s.capacity);
    }, 0);

    const bookedSlotUnits = todaysBookings.reduce((sum, b) => {
      const hrs = Math.max(
        1,
        (timeToMinutes(b.endTime) - timeToMinutes(b.startTime)) / 60
      );
      return sum + (b.space.type === "MEETING_ROOM" ? hrs : hrs * b.seats);
    }, 0);

    const occupancyPercent =
      totalSlotCapacity > 0
        ? Math.min(100, Math.round((bookedSlotUnits / totalSlotCapacity) * 100))
        : 0;

    const totalRevenuePaise =
      (paidBookingsAgg._sum.totalAmountPaise || 0) +
      (paidSubsAgg._sum.totalAmountPaise || 0);

    const todaysRevenuePaise = todaysBookings
      .filter((b) => b.paymentStatus === "PAID")
      .reduce((sum, b) => sum + b.totalAmountPaise, 0);

    return NextResponse.json({
      kpis: {
        todaysBookingsCount: todaysBookings.length,
        todaysRevenuePaise,
        totalConfirmedBookings,
        totalRevenuePaise,
        occupancyPercent,
        newLeadsCount,
      },
      recentBookings,
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/admin/overview error:", err);
    return NextResponse.json(
      { error: "Failed to load overview" },
      { status: 500 }
    );
  }
}
