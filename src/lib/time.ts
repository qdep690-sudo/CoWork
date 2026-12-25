// All scheduling logic operates in IST (Asia/Kolkata, UTC+05:30)

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getIstNow(): Date {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60 * 1000;
  return new Date(utcMs + IST_OFFSET_MS);
}

export function getIstTodayString(): string {
  const ist = getIstNow();
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, "0");
  const d = String(ist.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = mStr || "00";
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function formatDateDisplay(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function parseIstDateTime(dateStr: string, hhmm: string): Date {
  // Construct ISO string with +05:30 offset so UTC comparison is exact
  return new Date(`${dateStr}T${hhmm}:00+05:30`);
}

export function hoursUntilIstSlot(dateStr: string, startTime: string): number {
  const slotDate = parseIstDateTime(dateStr, startTime);
  const now = new Date();
  return (slotDate.getTime() - now.getTime()) / (1000 * 60 * 60);
}

export function intervalsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const s1 = timeToMinutes(aStart);
  const e1 = timeToMinutes(aEnd);
  const s2 = timeToMinutes(bStart);
  const e2 = timeToMinutes(bEnd);
  return s1 < e2 && s2 < e1;
}

export function generateHourlySlots(openHour = 9, closeHour = 21): string[] {
  const slots: string[] = [];
  for (let h = openHour; h < closeHour; h++) {
    slots.push(`${String(h).padStart(2, "0")}:00`);
  }
  return slots;
}

export function getAvailableSlotRanges(
  slots: Array<{ time: string; endTime: string; available: boolean }>,
  durationHours: number
): Array<{ startTime: string; endTime: string }> {
  if (
    !Number.isInteger(durationHours) ||
    durationHours < 1 ||
    durationHours > 12
  ) {
    return [];
  }

  const slotsByTime = new Map(slots.map((slot) => [slot.time, slot]));
  return slots.flatMap((startSlot) => {
    if (!startSlot.available) return [];

    const startMinutes = timeToMinutes(startSlot.time);
    const endMinutes = startMinutes + durationHours * 60;
    for (let minutes = startMinutes; minutes < endMinutes; minutes += 60) {
      const slot = slotsByTime.get(minutesToTime(minutes));
      if (!slot?.available || slot.endTime !== minutesToTime(minutes + 60)) {
        return [];
      }
    }

    return [{ startTime: startSlot.time, endTime: minutesToTime(endMinutes) }];
  });
}
