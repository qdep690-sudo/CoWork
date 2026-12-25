import type { Prisma, Space } from "@prisma/client";
import { prisma } from "./prisma";
import {
  generateHourlySlots,
  getIstCurrentMinutes,
  getIstTodayString,
  intervalsOverlap,
  minutesToTime,
  timeToMinutes,
} from "./time";
import { getWorkingHours } from "./settings";

export const SLOT_CONFLICT_MESSAGE =
  "Sorry, this time was just booked. Please choose another.";

export class SlotConflictError extends Error {
  constructor(message = SLOT_CONFLICT_MESSAGE) {
    super(message);
    this.name = "SlotConflictError";
  }
}

export interface SlotAvailability {
  time: string;
  endTime: string;
  available: boolean;
  remainingSeats: number;
  reason?: string;
}

export async function expireStaleHolds(
  tx: Prisma.TransactionClient | typeof prisma = prisma
) {
  await tx.booking.updateMany({
    where: {
      status: "HOLD",
      holdExpiresAt: { lt: new Date() },
    },
    data: {
      status: "EXPIRED",
    },
  });
}

export async function getDayAvailability(params: {
  space: Space;
  date: string;
  requestedSeats?: number;
}): Promise<{
  date: string;
  isHoliday: boolean;
  slots: SlotAvailability[];
}> {
  const { space, date, requestedSeats = 1 } = params;
  await expireStaleHolds();

  const workingHours = await getWorkingHours();
  const isHoliday = workingHours.holidays.includes(date);
  const openHour = space.openHour || workingHours.openHour || 9;
  const closeHour = space.closeHour || workingHours.closeHour || 21;

  const [bookings, blockedSlots] = await Promise.all([
    prisma.booking.findMany({
      where: {
        spaceId: space.id,
        bookingDate: date,
        status: { in: ["CONFIRMED", "PENDING_APPROVAL", "HOLD"] },
        paymentStatus: { not: "FAILED" },
      },
      select: {
        startTime: true,
        endTime: true,
        seats: true,
        status: true,
        holdExpiresAt: true,
      },
    }),
    prisma.blockedSlot.findMany({
      where: {
        date,
        OR: [{ spaceId: space.id }, { spaceId: null }],
      },
    }),
  ]);

  const now = new Date();
  const activeBookings = bookings.filter(
    (b) =>
      b.status === "CONFIRMED" ||
      b.status === "PENDING_APPROVAL" ||
      (b.status === "HOLD" && (!b.holdExpiresAt || b.holdExpiresAt > now))
  );

  const todayIst = getIstTodayString();
  const currentMinutesIst = getIstCurrentMinutes();

  const hourlyStarts = generateHourlySlots(openHour, closeHour);
  const slots: SlotAvailability[] = hourlyStarts.map((slotStart) => {
    const startMins = timeToMinutes(slotStart);
    const slotEnd = minutesToTime(startMins + 60);

    if (date < todayIst || (date === todayIst && startMins <= currentMinutesIst)) {
      return {
        time: slotStart,
        endTime: slotEnd,
        available: false,
        remainingSeats: 0,
        reason: "Past time",
      };
    }

    if (isHoliday) {
      return {
        time: slotStart,
        endTime: slotEnd,
        available: false,
        remainingSeats: 0,
        reason: "Holiday",
      };
    }

    const isBlocked = blockedSlots.some(
      (blk) =>
        blk.isFullDay ||
        intervalsOverlap(slotStart, slotEnd, blk.startTime, blk.endTime)
    );
    if (isBlocked) {
      return {
        time: slotStart,
        endTime: slotEnd,
        available: false,
        remainingSeats: 0,
        reason: "Blocked by admin",
      };
    }

    const overlapping = activeBookings.filter((b) =>
      intervalsOverlap(slotStart, slotEnd, b.startTime, b.endTime)
    );

    if (space.type === "MEETING_ROOM") {
      if (overlapping.length > 0) {
        const hasHold = overlapping.some((b) => b.status === "HOLD");
        return {
          time: slotStart,
          endTime: slotEnd,
          available: false,
          remainingSeats: 0,
          reason: hasHold ? "On 10-min hold" : "Booked",
        };
      }
      return {
        time: slotStart,
        endTime: slotEnd,
        available: true,
        remainingSeats: space.capacity,
      };
    }

    // Coworking hall: seat-based capacity
    const usedSeats = overlapping.reduce((sum, b) => sum + b.seats, 0);
    const remainingSeats = Math.max(0, space.capacity - usedSeats);
    const available = remainingSeats >= requestedSeats;
    return {
      time: slotStart,
      endTime: slotEnd,
      available,
      remainingSeats,
      reason: available ? undefined : "Full",
    };
  });

  return { date, isHoliday, slots };
}

export async function assertRangeAvailableTx(
  tx: Prisma.TransactionClient,
  params: {
    space: Space;
    bookingDate: string;
    startTime: string;
    endTime: string;
    seats: number;
    excludeBookingId?: string;
  }
) {
  const { space, bookingDate, startTime, endTime, seats, excludeBookingId } =
    params;

  await expireStaleHolds(tx);

  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  if (
    startMins < space.openHour * 60 ||
    endMins > space.closeHour * 60 ||
    endMins <= startMins
  ) {
    throw new Error(
      `Selected hours must be between ${space.openHour}:00 and ${space.closeHour}:00.`
    );
  }

  const todayIst = getIstTodayString();
  if (bookingDate < todayIst) {
    throw new Error("Cannot book a past date.");
  }
  if (bookingDate === todayIst) {
    const currentMins = getIstCurrentMinutes();
    if (startMins <= currentMins) {
      throw new Error("Selected start time has already passed today.");
    }
  }

  const workingHours = await getWorkingHours();
  if (workingHours.holidays.includes(bookingDate)) {
    throw new SlotConflictError(
      `CoWorkMysore is closed on ${bookingDate} (holiday).`
    );
  }

  const blocked = await tx.blockedSlot.findMany({
    where: {
      date: bookingDate,
      OR: [{ spaceId: space.id }, { spaceId: null }],
    },
  });

  const conflictBlock = blocked.find(
    (blk) =>
      blk.isFullDay ||
      intervalsOverlap(startTime, endTime, blk.startTime, blk.endTime)
  );
  if (conflictBlock) {
    throw new SlotConflictError(SLOT_CONFLICT_MESSAGE);
  }

  const bookings = await tx.booking.findMany({
    where: {
      spaceId: space.id,
      bookingDate,
      status: { in: ["CONFIRMED", "PENDING_APPROVAL", "HOLD"] },
      paymentStatus: { not: "FAILED" },
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
    },
    select: {
      startTime: true,
      endTime: true,
      seats: true,
      status: true,
      holdExpiresAt: true,
    },
  });

  const now = new Date();
  const active = bookings.filter(
    (b) =>
      b.status === "CONFIRMED" ||
      b.status === "PENDING_APPROVAL" ||
      (b.status === "HOLD" && (!b.holdExpiresAt || b.holdExpiresAt > now))
  );

  for (let m = startMins; m < endMins; m += 60) {
    const slotStart = minutesToTime(m);
    const slotEnd = minutesToTime(Math.min(endMins, m + 60));
    const overlapping = active.filter((b) =>
      intervalsOverlap(slotStart, slotEnd, b.startTime, b.endTime)
    );

    if (space.type === "MEETING_ROOM") {
      if (overlapping.length > 0) {
        throw new SlotConflictError(SLOT_CONFLICT_MESSAGE);
      }
    } else {
      const usedSeats = overlapping.reduce((s, b) => s + b.seats, 0);
      if (usedSeats + seats > space.capacity) {
        throw new SlotConflictError(SLOT_CONFLICT_MESSAGE);
      }
    }
  }
}
