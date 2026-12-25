import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertRangeAvailableTx } from "@/lib/availability";
import { hoursUntilIstSlot, minutesToTime, timeToMinutes } from "@/lib/time";
import { dateStringSchema, timeStringSchema } from "@/lib/validation";
import { getCancellationPolicy } from "@/lib/settings";

const schema = z.object({
  newDate: dateStringSchema,
  newStartTime: timeStringSchema,
});

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { code } = await context.params;
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid date or time" },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { bookingCode: code },
      include: { space: true },
    });

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (
      booking.customerEmail.toLowerCase() !== session.user.email.toLowerCase()
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (booking.status !== "CONFIRMED") {
      return NextResponse.json(
        { error: "Only confirmed bookings can be rescheduled." },
        { status: 400 }
      );
    }

    const policy = await getCancellationPolicy();
    const hoursUntil = hoursUntilIstSlot(booking.bookingDate, booking.startTime);
    if (hoursUntil < policy.partialHoursBefore) {
      return NextResponse.json(
        {
          error: `Rescheduling requires at least ${policy.partialHoursBefore} hours notice before the current slot.`,
        },
        { status: 400 }
      );
    }

    const durationMins =
      timeToMinutes(booking.endTime) - timeToMinutes(booking.startTime);
    const newStartMins = timeToMinutes(parsed.data.newStartTime);
    const newEndTime = minutesToTime(newStartMins + durationMins);

    const updated = await prisma.$transaction(
      async (tx) => {
        await assertRangeAvailableTx(tx, {
          space: booking.space,
          bookingDate: parsed.data.newDate,
          startTime: parsed.data.newStartTime,
          endTime: newEndTime,
          seats: booking.seats,
          excludeBookingId: booking.id,
        });

        return tx.booking.update({
          where: { id: booking.id },
          data: {
            bookingDate: parsed.data.newDate,
            startTime: parsed.data.newStartTime,
            endTime: newEndTime,
            reminderSentAt: null,
          },
        });
      },
      { isolationLevel: "Serializable" }
    );

    return NextResponse.json({ ok: true, booking: updated });
  } catch (err) {
    console.error("POST /api/bookings/[code]/reschedule error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to reschedule booking",
      },
      { status: 409 }
    );
  }
}
