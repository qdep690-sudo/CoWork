import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDayAvailability } from "@/lib/availability";
import {
  getAvailableSlotRanges,
  getIstTodayString,
  timeToMinutes,
} from "@/lib/time";
import { calculateBookingPrice } from "@/lib/pricing";

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

async function searchAvailableSpaces(searchParams: URLSearchParams) {
  const date = searchParams.get("date") || "";
  const startTime = searchParams.get("startTime") || "";
  const endTime = searchParams.get("endTime") || "";
  const durationType = searchParams.get("durationType");
  const seats = Number(searchParams.get("seats"));

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  }
  if (!TIME_PATTERN.test(startTime) || !TIME_PATTERN.test(endTime)) {
    return NextResponse.json({ error: "Invalid time range" }, { status: 400 });
  }
  if (
    !Number.isInteger(seats) ||
    seats < 1 ||
    (durationType !== "HOURLY" &&
      durationType !== "HALF_DAY" &&
      durationType !== "FULL_DAY")
  ) {
    return NextResponse.json(
      { error: "Invalid booking search" },
      { status: 400 }
    );
  }

  const durationHours = (timeToMinutes(endTime) - timeToMinutes(startTime)) / 60;
  const durationIsValid =
    durationType === "FULL_DAY"
      ? startTime === "09:00" && endTime === "21:00"
      : durationType === "HALF_DAY"
      ? durationHours === 4
      : Number.isInteger(durationHours) && durationHours >= 1 && durationHours <= 12;

  if (!durationIsValid) {
    return NextResponse.json(
      { error: "The selected duration does not match the time range." },
      { status: 400 }
    );
  }

  const spaces = await prisma.space.findMany({
    where: {
      isActive: true,
      type: "MEETING_ROOM",
      capacity: { gte: seats },
    },
    orderBy: { sortOrder: "asc" },
  });

  const results = (
    await Promise.all(
      spaces.map(async (space) => {
        const availability = await getDayAvailability({
          space,
          date,
          requestedSeats: seats,
        });
        const availableRanges = getAvailableSlotRanges(
          availability.slots,
          durationHours
        );
        if (!availableRanges.some((slot) => slot.startTime === startTime)) {
          return null;
        }

        const availableSlots = availableRanges.map((slot) => ({
          ...slot,
          estimatedAmountPaise: calculateBookingPrice({
            space,
            startTime: slot.startTime,
            endTime: slot.endTime,
            durationType,
            seats,
            addons: [],
          }).totalAmountPaise,
        }));
        const images = Array.isArray(space.images)
          ? space.images.filter((image): image is string => typeof image === "string")
          : [];

        return {
          space: {
            id: space.id,
            slug: space.slug,
            name: space.name,
            capacity: space.capacity,
            hourlyRatePaise: space.hourlyRatePaise,
            halfDayRatePaise: space.halfDayRatePaise,
            fullDayRatePaise: space.fullDayRatePaise,
            images,
          },
          availableSlots,
        };
      })
    )
  ).filter((result): result is NonNullable<typeof result> => result !== null);

  return NextResponse.json({ date, startTime, endTime, seats, results });
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    if (searchParams.get("search") === "all") {
      return await searchAvailableSpaces(searchParams);
    }

    const spaceSlug = searchParams.get("spaceSlug") || "executive-meeting-room";
    const date = searchParams.get("date") || getIstTodayString();
    const seats = Math.max(1, Number(searchParams.get("seats") || "1"));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Invalid date" }, { status: 400 });
    }

    const space = await prisma.space.findUnique({
      where: { slug: spaceSlug, isActive: true },
    });
    if (!space) {
      return NextResponse.json({ error: "Space not found" }, { status: 404 });
    }

    const availability = await getDayAvailability({
      space,
      date,
      requestedSeats: seats,
    });

    return NextResponse.json({
      space: {
        id: space.id,
        slug: space.slug,
        name: space.name,
        type: space.type,
        capacity: space.capacity,
        hourlyRatePaise: space.hourlyRatePaise,
        halfDayRatePaise: space.halfDayRatePaise,
        fullDayRatePaise: space.fullDayRatePaise,
        peakMultiplier: space.peakMultiplier,
        peakStartHour: space.peakStartHour,
        peakEndHour: space.peakEndHour,
        openHour: space.openHour,
        closeHour: space.closeHour,
      },
      ...availability,
    });
  } catch (err) {
    console.error("GET /api/availability error:", err);
    return NextResponse.json(
      { error: "Failed to check availability" },
      { status: 500 }
    );
  }
}
