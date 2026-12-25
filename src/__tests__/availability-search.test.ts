import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    space: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/availability", () => ({
  getDayAvailability: vi.fn(),
}));

import { GET } from "../app/api/availability/route";
import { getDayAvailability } from "../lib/availability";
import { prisma } from "../lib/prisma";

const meetingRoom = {
  id: "room-id",
  slug: "meeting-room",
  name: "Meeting Room",
  nameKn: "Meeting Room",
  type: "MEETING_ROOM" as const,
  tagline: "A private meeting room",
  taglineKn: "A private meeting room",
  description: "Meeting room",
  descriptionKn: "Meeting room",
  capacity: 7,
  hourlyRatePaise: 10000,
  halfDayRatePaise: 30000,
  fullDayRatePaise: 50000,
  peakMultiplier: 1,
  peakStartHour: 10,
  peakEndHour: 18,
  openHour: 9,
  closeHour: 21,
  amenities: [],
  rules: [],
  images: ["/images/meeting-room.jpg"],
  isActive: true,
  sortOrder: 1,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

function createHourlySlots(unavailableTimes: string[] = []) {
  return Array.from({ length: 12 }, (_, index) => {
    const hour = index + 9;
    const time = `${String(hour).padStart(2, "0")}:00`;
    return {
      time,
      endTime: `${String(hour + 1).padStart(2, "0")}:00`,
      available: !unavailableTimes.includes(time),
      remainingSeats: unavailableTimes.includes(time) ? 0 : meetingRoom.capacity,
    };
  });
}

function searchRequest() {
  return new Request(
    "http://localhost/api/availability?search=all&date=2026-12-20&startTime=10%3A00&endTime=12%3A00&durationType=HOURLY&seats=3"
  );
}

describe("GET /api/availability multi-space search", () => {
  beforeEach(() => {
    vi.mocked(prisma.space.findMany).mockReset();
    vi.mocked(getDayAvailability).mockReset();
  });

  it("returns bookable spaces with continuous slots and price estimates", async () => {
    vi.mocked(prisma.space.findMany).mockResolvedValue([meetingRoom]);
    vi.mocked(getDayAvailability).mockResolvedValue({
      date: "2026-12-20",
      isHoliday: false,
      slots: createHourlySlots(),
    });

    const response = await GET(searchRequest());
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(prisma.space.findMany).toHaveBeenCalledWith({
      where: {
        isActive: true,
        type: "MEETING_ROOM",
        capacity: { gte: 3 },
      },
      orderBy: { sortOrder: "asc" },
    });
    expect(data.results).toHaveLength(1);
    expect(data.results[0].space.id).toBe("room-id");
    expect(data.results[0].space.images).toEqual([
      "/images/meeting-room.jpg",
    ]);
    expect(data.results[0].availableSlots).toContainEqual({
      startTime: "10:00",
      endTime: "12:00",
      estimatedAmountPaise: 20000,
    });
  });

  it("excludes a space if any hour in the requested range is unavailable", async () => {
    vi.mocked(prisma.space.findMany).mockResolvedValue([meetingRoom]);
    vi.mocked(getDayAvailability).mockResolvedValue({
      date: "2026-12-20",
      isHoliday: false,
      slots: createHourlySlots(["11:00"]),
    });

    const response = await GET(searchRequest());
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.results).toEqual([]);
  });
});
