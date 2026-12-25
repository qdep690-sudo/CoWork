import { timeToMinutes } from "./time";
import type { CancellationPolicy } from "./constants";

export interface SpacePricingInput {
  type: "MEETING_ROOM" | "COWORKING_HALL";
  hourlyRatePaise: number;
  halfDayRatePaise: number;
  fullDayRatePaise: number;
  peakMultiplier: number;
  peakStartHour: number;
  peakEndHour: number;
}

export interface AddonSelection {
  slug: string;
  name: string;
  pricePaise: number;
  qty: number;
}

export interface CouponInput {
  code: string;
  discountType: "PERCENT" | "FLAT";
  discountValue: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
}

export interface PriceBreakdown {
  spaceGrossPaise: number;
  addonsTotalPaise: number;
  grossTotalPaise: number;
  discountPaise: number;
  totalAmountPaise: number;
  baseAmountPaise: number;
  gstAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  hours: number;
}

export function splitTaxFreeAmount(totalAmountPaise: number): {
  baseAmountPaise: number;
  gstAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
} {
  if (totalAmountPaise <= 0) {
    return { baseAmountPaise: 0, gstAmountPaise: 0, cgstPaise: 0, sgstPaise: 0 };
  }
  return {
    baseAmountPaise: totalAmountPaise,
    gstAmountPaise: 0,
    cgstPaise: 0,
    sgstPaise: 0,
  };
}

export function calculateBookingPrice(params: {
  space: SpacePricingInput;
  startTime: string;
  endTime: string;
  durationType: "HOURLY" | "HALF_DAY" | "FULL_DAY";
  seats: number;
  addons: AddonSelection[];
  coupon?: CouponInput | null;
  occurrences?: number; // for recurring bookings
}): PriceBreakdown {
  const {
    space,
    startTime,
    endTime,
    durationType,
    seats,
    addons,
    coupon,
    occurrences = 1,
  } = params;

  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  const hours = Math.max(1, (endMins - startMins) / 60);
  const seatMultiplier = space.type === "COWORKING_HALL" ? Math.max(1, seats) : 1;

  let singleSpaceGross: number;

  if (durationType === "FULL_DAY") {
    singleSpaceGross = space.fullDayRatePaise * seatMultiplier;
  } else if (durationType === "HALF_DAY") {
    singleSpaceGross = space.halfDayRatePaise * seatMultiplier;
  } else {
    // Hourly calculation with optional peak-hour multiplier
    let hourlySum = 0;
    const startH = Math.floor(startMins / 60);
    const fullHours = Math.floor(hours);
    const remainderFraction = hours - fullHours;

    for (let i = 0; i < fullHours; i++) {
      const hour = startH + i;
      const isPeak =
        space.peakMultiplier > 1 &&
        hour >= space.peakStartHour &&
        hour < space.peakEndHour;
      hourlySum += Math.round(
        space.hourlyRatePaise * (isPeak ? space.peakMultiplier : 1)
      );
    }

    if (remainderFraction > 0) {
      const hour = startH + fullHours;
      const isPeak =
        space.peakMultiplier > 1 &&
        hour >= space.peakStartHour &&
        hour < space.peakEndHour;
      hourlySum += Math.round(
        space.hourlyRatePaise *
          remainderFraction *
          (isPeak ? space.peakMultiplier : 1)
      );
    }

    singleSpaceGross = hourlySum * seatMultiplier;
    if (space.type === "MEETING_ROOM") {
      const fitsMorningHalf = startMins >= 9 * 60 && endMins <= 15 * 60;
      const fitsAfternoonHalf = startMins >= 15 * 60 && endMins <= 21 * 60;
      if (fitsMorningHalf || fitsAfternoonHalf) {
        if (space.halfDayRatePaise > 0) {
          singleSpaceGross = Math.min(singleSpaceGross, space.halfDayRatePaise);
        }
      } else if (space.fullDayRatePaise > 0) {
        singleSpaceGross = Math.min(singleSpaceGross, space.fullDayRatePaise);
      }
    }
  }

  const singleAddonsTotal = addons.reduce(
    (sum, item) => sum + item.pricePaise * Math.max(0, item.qty),
    0
  );

  const spaceGrossPaise = singleSpaceGross * occurrences;
  const addonsTotalPaise = singleAddonsTotal * occurrences;
  const grossTotalPaise = spaceGrossPaise + addonsTotalPaise;

  const discountPaise = computeCouponDiscount(grossTotalPaise, coupon);
  const totalAmountPaise = Math.max(0, grossTotalPaise - discountPaise);
  const { baseAmountPaise, gstAmountPaise, cgstPaise, sgstPaise } =
    splitTaxFreeAmount(totalAmountPaise);

  return {
    spaceGrossPaise,
    addonsTotalPaise,
    grossTotalPaise,
    discountPaise,
    totalAmountPaise,
    baseAmountPaise,
    gstAmountPaise,
    cgstPaise,
    sgstPaise,
    hours,
  };
}

export function computeCouponDiscount(
  grossTotalPaise: number,
  coupon?: CouponInput | null
): number {
  if (!coupon) return 0;
  if (grossTotalPaise < coupon.minOrderPaise) return 0;

  let discount: number;
  if (coupon.discountType === "PERCENT") {
    discount = Math.round((grossTotalPaise * coupon.discountValue) / 100);
    if (coupon.maxDiscountPaise && discount > coupon.maxDiscountPaise) {
      discount = coupon.maxDiscountPaise;
    }
  } else {
    discount = coupon.discountValue;
  }
  return Math.min(grossTotalPaise, Math.max(0, discount));
}

export function calculateRefundAmount(params: {
  totalPaidPaise: number;
  hoursUntilStart: number;
  policy: CancellationPolicy;
}): { refundPercent: number; refundPaise: number; tierLabel: string } {
  const { totalPaidPaise, hoursUntilStart, policy } = params;
  if (hoursUntilStart >= policy.freeHoursBefore) {
    return {
      refundPercent: 100,
      refundPaise: totalPaidPaise,
      tierLabel: `Full refund (${policy.freeHoursBefore}+ hrs notice)`,
    };
  }
  if (hoursUntilStart >= policy.partialHoursBefore) {
    const pct = policy.partialRefundPercent;
    return {
      refundPercent: pct,
      refundPaise: Math.round((totalPaidPaise * pct) / 100),
      tierLabel: `${pct}% partial refund (${policy.partialHoursBefore}-${policy.freeHoursBefore} hrs notice)`,
    };
  }
  return {
    refundPercent: 0,
    refundPaise: 0,
    tierLabel: `No refund (within ${policy.partialHoursBefore} hrs of slot)`,
  };
}
