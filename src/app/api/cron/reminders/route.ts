import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendBookingReminderEmail } from "@/lib/email";
import { getIstTodayString, addDaysToDateString, hoursUntilIstSlot } from "@/lib/time";

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = getIstTodayString();
  const tomorrow = addDaysToDateString(today, 1);

  const bookings = await prisma.booking.findMany({
    where: {
      status: "CONFIRMED",
      reminderSentAt: null,
      bookingDate: { in: [today, tomorrow] },
    },
    include: { space: true },
  });

  let sentCount = 0;
  for (const b of bookings) {
    const hrs = hoursUntilIstSlot(b.bookingDate, b.startTime);
    // Send reminder if booking is within next 24 hours and hasn't started yet
    if (hrs > 0 && hrs <= 24) {
      await sendBookingReminderEmail({
        bookingCode: b.bookingCode,
        customerName: b.customerName,
        customerEmail: b.customerEmail,
        spaceName: b.space.name,
        bookingDate: b.bookingDate,
        startTime: b.startTime,
        endTime: b.endTime,
      });
      await prisma.booking.update({
        where: { id: b.id },
        data: { reminderSentAt: new Date() },
      });
      sentCount += 1;
    }
  }

  return NextResponse.json({ ok: true, remindersSent: sentCount });
}
