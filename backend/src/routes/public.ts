import { Router } from "express";
import { prisma } from "../lib/prisma";
import { getPublicHomeData } from "../lib/public-data";
import { getCancellationPolicy, getGallery } from "../lib/settings";
import { getDayAvailability } from "../lib/availability";
import {
  getAvailableSlotRanges,
  getIstTodayString,
  timeToMinutes,
} from "../lib/time";
import { calculateBookingPrice } from "../lib/pricing";
import { computeCouponDiscount } from "../lib/pricing";
import { z } from "zod";
import {
  contactFormSchema,
  reviewSchema,
  tourRequestSchema,
} from "../lib/validation";
import { sendOwnerLeadAlert } from "../lib/email";
import { sendEmail, SmtpEmailError } from "../lib/smtp-email";
import { checkRateLimit, getClientIp } from "../lib/rate-limit";
import { getUserSession } from "../lib/auth";

export const publicRouter = Router();

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

publicRouter.get("/public/home", async (_req, res) => {
  const data = await getPublicHomeData();
  res.json({
    ...data,
    initialDate: getIstTodayString(),
  });
});

publicRouter.get("/public/spaces/:slug", async (req, res) => {
  try {
    const space = await prisma.space.findUnique({
      where: { slug: req.params.slug, isActive: true },
    });
    if (!space) {
      res.status(404).json({ error: "Space not found" });
      return;
    }
    res.json({ space });
  } catch (err) {
    console.error("GET /api/public/spaces/:slug error:", err);
    res.status(500).json({ error: "Failed to load space" });
  }
});

publicRouter.get("/public/booking-confirmation/:code", async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { bookingCode: req.params.code },
      include: { space: true, invoice: true },
    });
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    res.json({ booking });
  } catch (err) {
    console.error("GET /api/public/booking-confirmation/:code error:", err);
    res.status(500).json({ error: "Failed to load booking confirmation" });
  }
});

publicRouter.get("/public/policies", async (_req, res) => {
  const [cancellationPolicy, gallery] = await Promise.all([
    getCancellationPolicy(),
    getGallery(),
  ]);
  res.json({ cancellationPolicy, gallery });
});

publicRouter.get("/spaces", async (_req, res) => {
  try {
    const [spaces, addons, plans] = await Promise.all([
      prisma.space.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.addon.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.plan.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    res.setHeader("Cache-Control", "no-store");
    res.json({ spaces, addons, plans });
  } catch (err) {
    console.error("GET /api/spaces error:", err);
    res.status(500).json({ error: "Failed to load spaces" });
  }
});

publicRouter.get("/availability", async (req, res) => {
  try {
    if (req.query.search === "all") {
      const date = String(req.query.date || "");
      const startTime = String(req.query.startTime || "");
      const endTime = String(req.query.endTime || "");
      const durationType = req.query.durationType;
      const seats = Number(req.query.seats);

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.status(400).json({ error: "Invalid date" });
        return;
      }
      if (!TIME_PATTERN.test(startTime) || !TIME_PATTERN.test(endTime)) {
        res.status(400).json({ error: "Invalid time range" });
        return;
      }
      if (
        !Number.isInteger(seats) ||
        seats < 1 ||
        (durationType !== "HOURLY" &&
          durationType !== "HALF_DAY" &&
          durationType !== "FULL_DAY")
      ) {
        res.status(400).json({ error: "Invalid booking search" });
        return;
      }

      const durationHours =
        (timeToMinutes(endTime) - timeToMinutes(startTime)) / 60;
      const durationIsValid =
        durationType === "FULL_DAY"
          ? startTime === "09:00" && endTime === "21:00"
          : durationType === "HALF_DAY"
          ? durationHours === 4
          : Number.isInteger(durationHours) &&
            durationHours >= 1 &&
            durationHours <= 12;

      if (!durationIsValid) {
        res.status(400).json({
          error: "The selected duration does not match the time range.",
        });
        return;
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
              ? space.images.filter(
                  (image): image is string => typeof image === "string"
                )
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
      ).filter(
        (result): result is NonNullable<typeof result> => result !== null
      );

      res.json({ date, startTime, endTime, seats, results });
      return;
    }

    const spaceSlug = String(req.query.spaceSlug || "executive-meeting-room");
    const date = String(req.query.date || getIstTodayString());
    const seats = Math.max(1, Number(req.query.seats || "1"));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: "Invalid date" });
      return;
    }

    const space = await prisma.space.findUnique({
      where: { slug: spaceSlug, isActive: true },
    });
    if (!space) {
      res.status(404).json({ error: "Space not found" });
      return;
    }

    const availability = await getDayAvailability({
      space,
      date,
      requestedSeats: seats,
    });

    res.setHeader("Cache-Control", "no-store");
    res.json({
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
    res.status(500).json({ error: "Failed to check availability" });
  }
});

const couponValidateSchema = z.object({
  code: z.string().trim().min(1).toUpperCase(),
  grossTotalPaise: z.number().int().min(0),
});

publicRouter.post("/coupons/validate", async (req, res) => {
  try {
    const parsed = couponValidateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid coupon request" });
      return;
    }

    const coupon = await prisma.coupon.findUnique({
      where: { code: parsed.data.code },
    });

    if (!coupon || !coupon.isActive) {
      res.status(404).json({ error: "Coupon code is invalid or inactive." });
      return;
    }

    const now = new Date();
    if (coupon.validFrom && coupon.validFrom > now) {
      res.status(400).json({ error: "This coupon is not active yet." });
      return;
    }
    if (coupon.validUntil && coupon.validUntil < now) {
      res.status(400).json({ error: "This coupon has expired." });
      return;
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      res.status(400).json({ error: "Coupon usage limit reached." });
      return;
    }
    if (parsed.data.grossTotalPaise < coupon.minOrderPaise) {
      res.status(400).json({
        error: `Minimum order of Rs. ${Math.round(
          coupon.minOrderPaise / 100
        )} required for this coupon.`,
      });
      return;
    }

    const discountPaise = computeCouponDiscount(
      parsed.data.grossTotalPaise,
      coupon
    );

    res.json({
      valid: true,
      code: coupon.code,
      description: coupon.description,
      discountPaise,
    });
  } catch (err) {
    console.error("POST /api/coupons/validate error:", err);
    res.status(500).json({ error: "Failed to validate coupon" });
  }
});

publicRouter.post("/tours", async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`tour:${ip}`, 8, 60 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        error: "Too many requests. Please call or WhatsApp +91 98455 40209.",
      });
      return;
    }

    const parsed = tourRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid tour request",
      });
      return;
    }

    const tour = await prisma.tourRequest.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        company: parsed.data.company || null,
        preferredDate: parsed.data.preferredDate,
        preferredTime: parsed.data.preferredTime,
        interestType: parsed.data.interestType,
        message: parsed.data.message || null,
        status: "NEW",
      },
    });

    await sendOwnerLeadAlert({
      kind: "Tour Request",
      name: tour.name,
      email: tour.email,
      phone: tour.phone,
      details: `Preferred Date: ${tour.preferredDate}\nPreferred Time: ${tour.preferredTime}\nInterest: ${tour.interestType}\nCompany: ${tour.company || "-"}\nMessage: ${tour.message || "-"}`,
    });

    res.json({ ok: true, id: tour.id });
  } catch (err) {
    console.error("POST /api/tours error:", err);
    res.status(500).json({ error: "Failed to submit tour request" });
  }
});

const businessEnquirySchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Enter a valid 10-digit mobile number"),
  email: z
    .string()
    .trim()
    .email("Valid email is required")
    .toLowerCase()
    .optional()
    .or(z.literal("")),
  service: z.string().trim().min(2, "Service is required").max(120),
  message: z.string().trim().max(1000).optional().or(z.literal("")),
});

publicRouter.post("/business-enquiries", async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`business-enquiry:${ip}`, 10, 60 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        error: "Too many enquiries. Please call 9845540209.",
      });
      return;
    }

    const parsed = businessEnquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid enquiry details",
      });
      return;
    }

    const enquiry = await prisma.tourRequest.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email || `${parsed.data.phone}@enquiries.coworkmysore.local`,
        phone: parsed.data.phone,
        preferredDate: getIstTodayString(),
        preferredTime: parsed.data.service,
        interestType: "BUSINESS_SERVICE",
        message: parsed.data.message || null,
        status: "NEW",
      },
    });

    const ownerEmail = process.env.OWNER_EMAIL?.trim();
    if (ownerEmail) {
      try {
        await sendEmail({
          to: ownerEmail,
          subject: `New Enquiry: ${parsed.data.service} — ${parsed.data.name}`,
          html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#172033"><h2>New Enquiry</h2><p><strong>Service:</strong> ${parsed.data.service}<br/><strong>Name:</strong> ${parsed.data.name}<br/><strong>Phone:</strong> ${parsed.data.phone}</p></div>`,
          text: `New Enquiry\nService: ${parsed.data.service}\nName: ${parsed.data.name}\nPhone: ${parsed.data.phone}`,
        });
      } catch (emailErr) {
        const code =
          emailErr instanceof SmtpEmailError
            ? emailErr.code
            : emailErr instanceof Error
            ? emailErr.name
            : "UNKNOWN";
        console.error("[Business enquiry owner email failed]", enquiry.id, code);
      }
    }

    res.json({ ok: true, id: enquiry.id });
  } catch (err) {
    console.error("POST /api/business-enquiries error:", err);
    res.status(500).json({ error: "Failed to submit enquiry" });
  }
});

publicRouter.post("/contact", async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`contact:${ip}`, 8, 60 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        error: "Too many messages. Please call +91 98455 40209.",
      });
      return;
    }

    const parsed = contactFormSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid contact form",
      });
      return;
    }

    const lead = await prisma.tourRequest.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email || `${parsed.data.phone}@contact.coworkmysore.local`,
        phone: parsed.data.phone,
        preferredDate: getIstTodayString(),
        preferredTime: "Contact Form",
        interestType: "GENERAL",
        message: parsed.data.message
          ? `[${parsed.data.subject || "Contact"}] ${parsed.data.message}`
          : null,
        status: "NEW",
      },
    });

    await sendOwnerLeadAlert({
      kind: "Contact Inquiry",
      name: lead.name,
      email: parsed.data.email || "Not provided",
      phone: lead.phone,
      details: parsed.data.message
        ? `Subject: ${parsed.data.subject || "Contact"}\n\n${parsed.data.message}`
        : `Name: ${lead.name}\nPhone: ${lead.phone}`,
    });

    res.json({ ok: true, id: lead.id });
  } catch (err) {
    console.error("POST /api/contact error:", err);
    res.status(500).json({ error: "Failed to submit contact inquiry" });
  }
});

publicRouter.get("/reviews", async (_req, res) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { isPublished: true },
      orderBy: { createdAt: "desc" },
      take: 12,
    });
    res.json({ reviews });
  } catch (err) {
    console.error("GET /api/reviews error:", err);
    res.status(500).json({ error: "Failed to load reviews" });
  }
});

publicRouter.post("/reviews", async (req, res) => {
  try {
    const session = await getUserSession(req);
    if (!session?.email) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid review",
      });
      return;
    }

    const booking = await prisma.booking.findUnique({
      where: { bookingCode: parsed.data.bookingCode },
      include: { review: true },
    });

    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }
    if (booking.customerEmail.toLowerCase() !== session.email.toLowerCase()) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (!["CONFIRMED", "COMPLETED"].includes(booking.status)) {
      res.status(400).json({
        error: "Only confirmed or completed bookings can be reviewed.",
      });
      return;
    }
    if (booking.review) {
      res.status(400).json({
        error: "Review already submitted for this booking.",
      });
      return;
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

    res.json({ ok: true, review });
  } catch (err) {
    console.error("POST /api/reviews error:", err);
    res.status(500).json({ error: "Failed to submit review" });
  }
});
