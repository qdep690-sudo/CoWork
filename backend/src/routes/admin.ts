import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { adminLoginSchema } from "../lib/validation";
import {
  clearAdminSessionCookie,
  getAdminSession,
  requireAdminSession,
  setAdminSessionCookie,
  signAdminToken,
} from "../lib/admin-auth";
import { checkRateLimit, getClientIp } from "../lib/rate-limit";
import { getIstTodayString, timeToMinutes } from "../lib/time";
import { assertRangeAvailableTx } from "../lib/availability";
import { calculateBookingPrice, splitTaxFreeAmount } from "../lib/pricing";
import { generateCode } from "../lib/utils";
import { issueRazorpayRefund } from "../lib/razorpay";
import {
  sendCancellationEmail,
  sendRegistrationDecisionEmail,
} from "../lib/email";
import { sendBookingWhatsAppNotificationOnce } from "../lib/booking-whatsapp";
import {
  sendBookingApprovedEmail,
  sendBookingRejectedEmail,
} from "../lib/booking-emails";
import { sendEmail, SmtpEmailError } from "../lib/smtp-email";
import {
  getTwilioWhatsAppConfigurationDiagnostics,
  sendWhatsAppText,
  TwilioWhatsAppError,
} from "../lib/twilio-whatsapp";
import type { InvoiceLineItem } from "../lib/invoice-pdf";

export const adminRouter = Router();

function handleAdminError(res: Response, err: unknown, fallback: string) {
  if (err instanceof Error && err.message === "UNAUTHORIZED") {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  if (err instanceof Error && err.message === "FORBIDDEN") {
    res.status(403).json({ error: "Owner access required" });
    return;
  }
  console.error(fallback, err);
  res.status(500).json({ error: fallback });
}

function csvEscape(val: string | number | null | undefined): string {
  const str = val == null ? "" : String(val);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// --- Auth ---
adminRouter.post("/admin/login", async (req, res) => {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`admin-login:${ip}`, 10, 15 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        error: "Too many login attempts. Try again in 15 minutes.",
      });
      return;
    }

    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid email or password" });
      return;
    }

    const admin = await prisma.adminUser.findUnique({
      where: { email: parsed.data.email },
    });

    if (!admin || !admin.isActive) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const match = await bcrypt.compare(parsed.data.password, admin.passwordHash);
    if (!match) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const token = await signAdminToken({
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    });

    setAdminSessionCookie(res, token);
    res.json({
      ok: true,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (err) {
    console.error("POST /api/admin/login error:", err);
    res.status(500).json({ error: "Login failed" });
  }
});

adminRouter.post("/admin/logout", (_req, res) => {
  clearAdminSessionCookie(res);
  res.json({ ok: true });
});

adminRouter.get("/admin/me", async (req, res) => {
  const admin = await getAdminSession(req);
  if (!admin) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  res.json({ admin });
});

// --- Overview ---
adminRouter.get("/admin/overview", async (req, res) => {
  try {
    await requireAdminSession(req);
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

    res.json({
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
    handleAdminError(res, err, "Failed to load overview");
  }
});

// --- Spaces & Plans ---
const updateSpaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).optional(),
  tagline: z.string().min(2).optional(),
  description: z.string().min(5).optional(),
  capacity: z.number().int().min(1).max(100).optional(),
  hourlyRatePaise: z.number().int().min(0).optional(),
  halfDayRatePaise: z.number().int().min(0).optional(),
  fullDayRatePaise: z.number().int().min(0).optional(),
  peakMultiplier: z.number().min(1).max(3).optional(),
  peakStartHour: z.number().int().min(0).max(23).optional(),
  peakEndHour: z.number().int().min(1).max(24).optional(),
  openHour: z.number().int().min(0).max(23).optional(),
  closeHour: z.number().int().min(1).max(24).optional(),
  amenities: z.array(z.string()).optional(),
  rules: z.array(z.string()).optional(),
  images: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

adminRouter.get("/admin/spaces", async (req, res) => {
  try {
    await requireAdminSession(req);
    const spaces = await prisma.space.findMany({ orderBy: { sortOrder: "asc" } });
    res.json({ spaces });
  } catch (err) {
    handleAdminError(res, err, "Failed to load spaces");
  }
});

adminRouter.patch("/admin/spaces", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = updateSpaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid space payload",
      });
      return;
    }
    const { id, ...rest } = parsed.data;
    const updated = await prisma.space.update({ where: { id }, data: rest });
    res.json({ space: updated });
  } catch (err) {
    handleAdminError(res, err, "Failed to update space");
  }
});

const updatePlanSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).optional(),
  pricePaise: z.number().int().min(0).optional(),
  durationDays: z.number().int().min(1).optional(),
  description: z.string().min(5).optional(),
  features: z.array(z.string()).optional(),
  isPopular: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

adminRouter.get("/admin/plans", async (req, res) => {
  try {
    await requireAdminSession(req);
    const plans = await prisma.plan.findMany({ orderBy: { sortOrder: "asc" } });
    res.json({ plans });
  } catch (err) {
    handleAdminError(res, err, "Failed to load plans");
  }
});

adminRouter.patch("/admin/plans", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = updatePlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid plan payload",
      });
      return;
    }
    const { id, ...rest } = parsed.data;
    const updated = await prisma.plan.update({ where: { id }, data: rest });
    res.json({ plan: updated });
  } catch (err) {
    handleAdminError(res, err, "Failed to update plan");
  }
});

// --- Bookings & Export ---
const walkinSchema = z.object({
  spaceId: z.string().min(1),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  durationType: z.enum(["HOURLY", "HALF_DAY", "FULL_DAY"]),
  seats: z.number().int().min(1).max(20).default(1),
  customerName: z.string().min(2),
  customerEmail: z.string().email().toLowerCase(),
  customerPhone: z.string().min(10),
  customerCompany: z.string().optional(),
  customTotalPaise: z.number().int().min(0).optional(),
  notes: z.string().optional(),
});

const patchBookingSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["CANCEL_AND_REFUND", "MARK_COMPLETED", "CONFIRM_WALKIN"]),
  refundPercent: z.number().min(0).max(100).default(100),
  reason: z.string().optional(),
});

adminRouter.get("/admin/bookings/export", async (req, res) => {
  try {
    await requireAdminSession(req);
    const dateFrom =
      typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined;
    const dateTo =
      typeof req.query.dateTo === "string" ? req.query.dateTo : undefined;

    const bookings = await prisma.booking.findMany({
      where: {
        status: { not: "EXPIRED" },
        ...(dateFrom || dateTo
          ? {
              bookingDate: {
                ...(dateFrom ? { gte: dateFrom } : {}),
                ...(dateTo ? { lte: dateTo } : {}),
              },
            }
          : {}),
      },
      include: { space: true, invoice: true },
      orderBy: [{ bookingDate: "desc" }, { createdAt: "desc" }],
    });

    const header = [
      "Booking Code",
      "Invoice Number",
      "Space",
      "Date",
      "Start Time",
      "End Time",
      "Seats",
      "Customer Name",
      "Email",
      "Phone",
      "Company",
      "Total (INR)",
      "Status",
      "Payment Status",
      "Source",
      "Razorpay Payment ID",
    ];

    const rows = bookings.map((b) => [
      b.bookingCode,
      b.invoice?.invoiceNumber || "",
      b.space.name,
      b.bookingDate,
      b.startTime,
      b.endTime,
      b.seats,
      b.customerName,
      b.customerEmail,
      b.customerPhone,
      b.customerCompany || "",
      (b.totalAmountPaise / 100).toFixed(2),
      b.status,
      b.paymentStatus,
      b.source,
      b.razorpayPaymentId || "",
    ]);

    const csv = [header, ...rows]
      .map((line) => line.map(csvEscape).join(","))
      .join("\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="coworkmysore-bookings.csv"`
    );
    res.status(200).send(csv);
  } catch (err) {
    handleAdminError(res, err, "Export failed");
  }
});

adminRouter.get("/admin/bookings", async (req, res) => {
  try {
    await requireAdminSession(req);
    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;
    const dateFrom =
      typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined;
    const dateTo =
      typeof req.query.dateTo === "string" ? req.query.dateTo : undefined;
    const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined;

    const bookings = await prisma.booking.findMany({
      where: {
        status: status && status !== "ALL" ? (status as never) : { not: "EXPIRED" },
        ...(dateFrom || dateTo
          ? {
              bookingDate: {
                ...(dateFrom ? { gte: dateFrom } : {}),
                ...(dateTo ? { lte: dateTo } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { bookingCode: { contains: q, mode: "insensitive" } },
                { customerName: { contains: q, mode: "insensitive" } },
                { customerEmail: { contains: q, mode: "insensitive" } },
                { customerPhone: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: { space: true, invoice: true },
      orderBy: [{ bookingDate: "desc" }, { createdAt: "desc" }],
      take: 200,
    });

    res.json({ bookings });
  } catch (err) {
    handleAdminError(res, err, "Failed to load bookings");
  }
});

adminRouter.post("/admin/bookings", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = walkinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid walk-in data",
      });
      return;
    }

    const data = parsed.data;
    const space = await prisma.space.findUnique({ where: { id: data.spaceId } });
    if (!space) {
      res.status(404).json({ error: "Space not found" });
      return;
    }

    const computed = calculateBookingPrice({
      space,
      startTime: data.startTime,
      endTime: data.endTime,
      durationType: data.durationType,
      seats: data.seats,
      addons: [],
    });

    const totalAmountPaise =
      data.customTotalPaise !== undefined
        ? data.customTotalPaise
        : computed.totalAmountPaise;
    const { baseAmountPaise, gstAmountPaise, cgstPaise, sgstPaise } =
      splitTaxFreeAmount(totalAmountPaise);

    const bookingCode = generateCode("WLK");
    const invoiceNumber = generateCode("INV-CWM");

    const user = await prisma.user.upsert({
      where: { email: data.customerEmail },
      update: { name: data.customerName, phone: data.customerPhone },
      create: {
        email: data.customerEmail,
        name: data.customerName,
        phone: data.customerPhone,
        company: data.customerCompany || null,
      },
    });

    const created = await prisma.$transaction(
      async (tx) => {
        await assertRangeAvailableTx(tx, {
          space,
          bookingDate: data.bookingDate,
          startTime: data.startTime,
          endTime: data.endTime,
          seats: data.seats,
        });

        const booking = await tx.booking.create({
          data: {
            bookingCode,
            userId: user.id,
            spaceId: space.id,
            bookingDate: data.bookingDate,
            startTime: data.startTime,
            endTime: data.endTime,
            durationType: data.durationType,
            seats: data.seats,
            addonsJson: [],
            customerName: data.customerName,
            customerEmail: data.customerEmail,
            customerPhone: data.customerPhone,
            customerCompany: data.customerCompany || null,
            baseAmountPaise,
            gstAmountPaise,
            totalAmountPaise,
            status: "CONFIRMED",
            paymentStatus: "PAID",
            source: "WALK_IN",
            notes: data.notes || "Walk-in booking added by admin",
          },
          include: { space: true },
        });

        const lineItems: InvoiceLineItem[] = [
          {
            description: `${space.name} on ${data.bookingDate} (${data.startTime}–${data.endTime}) [Walk-in]`,
            qty: data.seats,
            amountPaise: totalAmountPaise,
          },
        ];

        await tx.invoice.create({
          data: {
            invoiceNumber,
            bookingId: booking.id,
            customerName: data.customerName,
            customerEmail: data.customerEmail,
            customerPhone: data.customerPhone,
            customerCompany: data.customerCompany || null,
            lineItemsJson: lineItems as unknown as object,
            subtotalPaise: baseAmountPaise,
            cgstPaise,
            sgstPaise,
            totalPaise: totalAmountPaise,
          },
        });

        return booking;
      },
      { isolationLevel: "Serializable" }
    );

    res.json({ booking: created });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    res.status(409).json({
      error:
        err instanceof Error
          ? err.message
          : "Could not create walk-in booking",
    });
  }
});

adminRouter.patch("/admin/bookings", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = patchBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }

    const booking = await prisma.booking.findUnique({
      where: { id: parsed.data.id },
      include: { space: true },
    });
    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }

    if (parsed.data.action === "MARK_COMPLETED") {
      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "COMPLETED" },
      });
      res.json({ booking: updated });
      return;
    }

    if (parsed.data.action === "CONFIRM_WALKIN") {
      const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "CONFIRMED", paymentStatus: "PAID" },
      });
      res.json({ booking: updated });
      return;
    }

    const refundPaise =
      booking.paymentStatus === "PAID"
        ? Math.round(
            (booking.totalAmountPaise * parsed.data.refundPercent) / 100
          )
        : 0;

    let razorpayRefundId: string | null = null;
    if (refundPaise > 0 && booking.razorpayPaymentId) {
      const refund = await issueRazorpayRefund({
        paymentId: booking.razorpayPaymentId,
        amountPaise: refundPaise,
        notes: {
          bookingCode: booking.bookingCode,
          reason: parsed.data.reason || "Admin cancellation",
        },
      });
      razorpayRefundId = refund.id;
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: parsed.data.reason || "Cancelled by admin",
        refundAmountPaise: refundPaise,
        razorpayRefundId,
        paymentStatus:
          refundPaise === 0
            ? booking.paymentStatus
            : parsed.data.refundPercent === 100
            ? "REFUNDED"
            : "PARTIALLY_REFUNDED",
      },
    });

    await sendCancellationEmail({
      bookingCode: booking.bookingCode,
      customerName: booking.customerName,
      customerEmail: booking.customerEmail,
      spaceName: booking.space.name,
      bookingDate: booking.bookingDate,
      refundPaise,
      tierLabel: `Admin processed (${parsed.data.refundPercent}% refund)`,
    });

    res.json({ booking: updated });
  } catch (err) {
    handleAdminError(res, err, "Failed to update booking");
  }
});

// --- Approvals ---
const decisionSchema = z.object({
  kind: z.enum(["BOOKING", "MEMBERSHIP"]),
  id: z.string().min(1),
  action: z.enum(["APPROVE", "REJECT_AND_REFUND"]),
});

adminRouter.get("/admin/approvals", async (req, res) => {
  try {
    await requireAdminSession(req);
    const [pendingBookings, memberships] = await Promise.all([
      prisma.booking.findMany({
        where: { status: "PENDING_APPROVAL", paymentStatus: "PAID" },
        include: { space: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.planSubscription.findMany({
        where: { status: "AWAITING_APPROVAL", paymentStatus: "PAID" },
        include: { plan: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    const grouped = new Map<string, typeof pendingBookings>();
    for (const booking of pendingBookings) {
      const key = booking.razorpayOrderId || booking.id;
      grouped.set(key, [...(grouped.get(key) || []), booking]);
    }
    const bookings = Array.from(grouped.values()).map((items) => ({
      ...items[0],
      totalAmountPaise: items.reduce((sum, item) => sum + item.totalAmountPaise, 0),
      occurrencesCount: items.length,
    }));

    res.json({ bookings, memberships });
  } catch (err) {
    handleAdminError(res, err, "Failed to load registration approvals");
  }
});

adminRouter.patch("/admin/approvals", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid approval request" });
      return;
    }
    const { kind, id, action } = parsed.data;
    const approved = action === "APPROVE";

    if (kind === "BOOKING") {
      const booking = await prisma.booking.findUnique({
        where: { id },
        include: { space: true, invoice: true },
      });
      if (!booking) {
        res.status(404).json({ error: "Booking not found" });
        return;
      }

      const linkedBookings = booking.razorpayOrderId
        ? await prisma.booking.findMany({
            where: { razorpayOrderId: booking.razorpayOrderId },
            orderBy: { bookingDate: "asc" },
          })
        : [booking];
      if (
        linkedBookings.some(
          (item) =>
            item.status !== "PENDING_APPROVAL" ||
            item.paymentStatus !== "PAID"
        )
      ) {
        res.status(409).json({
          error:
            "This booking or one of its recurring sessions was already reviewed.",
        });
        return;
      }

      const totalBookingAmountPaise = linkedBookings.reduce(
        (sum, item) => sum + item.totalAmountPaise,
        0
      );
      let refundStatus: string | undefined;

      if (approved) {
        const result = await prisma.booking.updateMany({
          where: {
            id: { in: linkedBookings.map((item) => item.id) },
            status: "PENDING_APPROVAL",
            paymentStatus: "PAID",
          },
          data: { status: "CONFIRMED" },
        });
        if (result.count !== linkedBookings.length) {
          res.status(409).json({
            error: "Booking review was updated by another admin.",
          });
          return;
        }
      } else {
        const paymentId = booking.razorpayPaymentId;
        if (!paymentId) {
          res.status(409).json({
            error: "No payment reference is available for this booking.",
          });
          return;
        }
        const totalRefundPaise = totalBookingAmountPaise;
        const claimed = await prisma.booking.updateMany({
          where: {
            id: { in: linkedBookings.map((item) => item.id) },
            status: "PENDING_APPROVAL",
            paymentStatus: "PAID",
          },
          data: { status: "REJECTING" },
        });
        if (claimed.count !== linkedBookings.length) {
          res.status(409).json({
            error: "Booking review was updated by another admin.",
          });
          return;
        }

        let refund: Awaited<ReturnType<typeof issueRazorpayRefund>>;
        try {
          refund = await issueRazorpayRefund({
            paymentId,
            amountPaise: totalRefundPaise,
            notes: {
              bookingCode: booking.bookingCode,
              reason: "Booking rejected by admin",
            },
          });
          refundStatus = refund.status;
        } catch (err) {
          await prisma.booking.updateMany({
            where: {
              id: { in: linkedBookings.map((item) => item.id) },
              status: "REJECTING",
            },
            data: { status: "PENDING_APPROVAL" },
          });
          throw err;
        }

        await prisma.$transaction(async (tx) => {
          await tx.booking.updateMany({
            where: {
              id: { in: linkedBookings.map((item) => item.id) },
              status: "REJECTING",
            },
            data: {
              status: "CANCELLED",
              paymentStatus: "REFUNDED",
              cancelledAt: new Date(),
              cancellationReason: "Rejected by admin",
            },
          });
          await tx.booking.update({
            where: { id: booking.id },
            data: {
              refundAmountPaise: totalRefundPaise,
              razorpayRefundId: refund.id,
            },
          });
          await tx.paymentLog.create({
            data: {
              bookingId: booking.id,
              razorpayOrderId: booking.razorpayOrderId,
              razorpayPaymentId: paymentId,
              event: "admin.booking.rejected",
              amountPaise: totalRefundPaise,
              status: "REFUNDED",
              rawPayload: { refundId: refund.id, refundStatus: refund.status },
            },
          });
        });
      }

      const emailDetails = {
        bookingCode: booking.bookingCode,
        customerName: booking.customerName,
        customerEmail: booking.customerEmail,
        spaceName: booking.space.name,
        bookingDate: booking.bookingDate,
        startTime: booking.startTime,
        endTime: booking.endTime,
        durationType: booking.durationType,
        invoiceNumber: booking.invoice?.invoiceNumber,
        paymentId: booking.razorpayPaymentId,
        totalAmountPaise: totalBookingAmountPaise,
        sessions: linkedBookings.map((item) => ({
          bookingDate: item.bookingDate,
          startTime: item.startTime,
          endTime: item.endTime,
        })),
      };
      if (approved) {
        await sendBookingApprovedEmail(emailDetails);
        await sendBookingWhatsAppNotificationOnce("BOOKING_CONFIRMED", {
          bookingId: booking.id,
          bookingCode: booking.bookingCode,
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          whatsappOptIn: booking.whatsappOptIn,
          spaceName: booking.space.name,
          bookingDate: booking.bookingDate,
          startTime: booking.startTime,
          endTime: booking.endTime,
          totalAmountPaise: totalBookingAmountPaise,
          sessions: linkedBookings.map((item) => ({
            bookingDate: item.bookingDate,
            startTime: item.startTime,
            endTime: item.endTime,
          })),
        });
      } else {
        await sendBookingRejectedEmail({
          ...emailDetails,
          refundAmountPaise: totalBookingAmountPaise,
          refundStatus: refundStatus || "unknown",
        });
        await sendBookingWhatsAppNotificationOnce(
          "BOOKING_REJECTED",
          {
            bookingId: booking.id,
            bookingCode: booking.bookingCode,
            customerName: booking.customerName,
            customerPhone: booking.customerPhone,
            whatsappOptIn: booking.whatsappOptIn,
            spaceName: booking.space.name,
            bookingDate: booking.bookingDate,
            startTime: booking.startTime,
            endTime: booking.endTime,
            totalAmountPaise: totalBookingAmountPaise,
            sessions: linkedBookings.map((item) => ({
              bookingDate: item.bookingDate,
              startTime: item.startTime,
              endTime: item.endTime,
            })),
          },
          {
            amountPaise: totalBookingAmountPaise,
            status: refundStatus || "unknown",
          }
        );
      }
      res.json({ ok: true });
      return;
    }

    const membership = await prisma.planSubscription.findUnique({
      where: { id },
      include: { plan: true },
    });
    if (!membership) {
      res.status(404).json({ error: "Membership registration not found" });
      return;
    }
    if (
      membership.status !== "AWAITING_APPROVAL" ||
      membership.paymentStatus !== "PAID"
    ) {
      res.status(409).json({
        error: "This membership registration was already reviewed.",
      });
      return;
    }

    if (approved) {
      const result = await prisma.planSubscription.updateMany({
        where: {
          id: membership.id,
          status: "AWAITING_APPROVAL",
          paymentStatus: "PAID",
        },
        data: { status: "ACTIVE" },
      });
      if (result.count !== 1) {
        res.status(409).json({
          error: "Membership review was updated by another admin.",
        });
        return;
      }
    } else {
      if (!membership.razorpayPaymentId) {
        res.status(409).json({
          error: "No payment reference is available for this membership.",
        });
        return;
      }
      const claimed = await prisma.planSubscription.updateMany({
        where: {
          id: membership.id,
          status: "AWAITING_APPROVAL",
          paymentStatus: "PAID",
        },
        data: { status: "REJECTING" },
      });
      if (claimed.count !== 1) {
        res.status(409).json({
          error: "Membership review was updated by another admin.",
        });
        return;
      }

      let refund: Awaited<ReturnType<typeof issueRazorpayRefund>>;
      try {
        refund = await issueRazorpayRefund({
          paymentId: membership.razorpayPaymentId,
          amountPaise: membership.totalAmountPaise,
          notes: {
            subscriptionCode: membership.subscriptionCode,
            reason: "Membership registration rejected by admin",
          },
        });
      } catch (err) {
        await prisma.planSubscription.updateMany({
          where: { id: membership.id, status: "REJECTING" },
          data: { status: "AWAITING_APPROVAL" },
        });
        throw err;
      }

      await prisma.$transaction(async (tx) => {
        await tx.planSubscription.update({
          where: { id: membership.id },
          data: {
            status: "CANCELLED",
            paymentStatus: "REFUNDED",
            refundAmountPaise: membership.totalAmountPaise,
            razorpayRefundId: refund.id,
            cancellationReason: "Rejected by admin",
          },
        });
        await tx.paymentLog.create({
          data: {
            subscriptionId: membership.id,
            razorpayOrderId: membership.razorpayOrderId,
            razorpayPaymentId: membership.razorpayPaymentId,
            event: "admin.membership.rejected",
            amountPaise: membership.totalAmountPaise,
            status: "REFUNDED",
            rawPayload: { refundId: refund.id, refundStatus: refund.status },
          },
        });
      });
    }

    await sendRegistrationDecisionEmail({
      customerName: membership.customerName,
      customerEmail: membership.customerEmail,
      referenceCode: membership.subscriptionCode,
      offering: `${membership.plan.name} (${membership.startDate} to ${membership.endDate})`,
      approved,
      refundPaise: approved ? 0 : membership.totalAmountPaise,
    });
    res.json({ ok: true });
  } catch (err) {
    handleAdminError(res, err, "Failed to process approval");
  }
});

// --- Blocked Slots ---
const createBlockedSchema = z.object({
  spaceId: z.string().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).default("09:00"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).default("21:00"),
  isFullDay: z.boolean().default(false),
  reason: z.string().min(2).max(200),
});

adminRouter.get("/admin/blocked-slots", async (req, res) => {
  try {
    await requireAdminSession(req);
    const blockedSlots = await prisma.blockedSlot.findMany({
      include: { space: { select: { name: true, slug: true } } },
      orderBy: [{ date: "desc" }, { startTime: "asc" }],
    });
    res.json({ blockedSlots });
  } catch (err) {
    handleAdminError(res, err, "Failed to load blocked slots");
  }
});

adminRouter.post("/admin/blocked-slots", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = createBlockedSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid blocked slot",
      });
      return;
    }
    const slot = await prisma.blockedSlot.create({
      data: {
        spaceId: parsed.data.spaceId || null,
        date: parsed.data.date,
        startTime: parsed.data.isFullDay ? "09:00" : parsed.data.startTime,
        endTime: parsed.data.isFullDay ? "21:00" : parsed.data.endTime,
        isFullDay: parsed.data.isFullDay,
        reason: parsed.data.reason,
      },
      include: { space: { select: { name: true, slug: true } } },
    });
    res.json({ blockedSlot: slot });
  } catch (err) {
    handleAdminError(res, err, "Failed to create blocked slot");
  }
});

adminRouter.delete("/admin/blocked-slots", async (req, res) => {
  try {
    await requireAdminSession(req);
    const id = typeof req.query.id === "string" ? req.query.id : "";
    if (!id) {
      res.status(400).json({ error: "Missing id" });
      return;
    }
    await prisma.blockedSlot.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    handleAdminError(res, err, "Failed to delete blocked slot");
  }
});

// --- Coupons ---
const couponSchema = z.object({
  code: z.string().trim().min(2).max(24).toUpperCase(),
  description: z.string().min(2).max(200),
  discountType: z.enum(["PERCENT", "FLAT"]),
  discountValue: z.number().int().min(1),
  minOrderPaise: z.number().int().min(0).default(0),
  maxDiscountPaise: z.number().int().min(0).nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  validUntil: z.string().nullable().optional(),
});

adminRouter.get("/admin/coupons", async (req, res) => {
  try {
    await requireAdminSession(req);
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
    });
    res.json({ coupons });
  } catch (err) {
    handleAdminError(res, err, "Failed to load coupons");
  }
});

adminRouter.post("/admin/coupons", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = couponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid coupon",
      });
      return;
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: parsed.data.code,
        description: parsed.data.description,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        minOrderPaise: parsed.data.minOrderPaise,
        maxDiscountPaise: parsed.data.maxDiscountPaise ?? null,
        usageLimit: parsed.data.usageLimit ?? null,
        validUntil: parsed.data.validUntil
          ? new Date(parsed.data.validUntil)
          : null,
        isActive: true,
      },
    });
    res.json({ coupon });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    res.status(400).json({
      error: "Failed to create coupon (code may already exist)",
    });
  }
});

adminRouter.patch("/admin/coupons", async (req, res) => {
  try {
    await requireAdminSession(req);
    const id = String(req.body?.id || "");
    const isActive = Boolean(req.body?.isActive);
    const updated = await prisma.coupon.update({
      where: { id },
      data: { isActive },
    });
    res.json({ coupon: updated });
  } catch (err) {
    handleAdminError(res, err, "Failed to update coupon");
  }
});

// --- Leads & Customers ---
const updateLeadSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["NEW", "CONTACTED", "SCHEDULED", "CONVERTED", "CLOSED"]),
  notes: z.string().max(1000).optional(),
});

adminRouter.get("/admin/leads", async (req, res) => {
  try {
    await requireAdminSession(req);
    const [leads, customers] = await Promise.all([
      prisma.tourRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      prisma.user.findMany({
        include: {
          _count: { select: { bookings: true, subscriptions: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    ]);

    res.json({ leads, customers });
  } catch (err) {
    handleAdminError(res, err, "Failed to load leads & customers");
  }
});

adminRouter.patch("/admin/leads", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = updateLeadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid lead update" });
      return;
    }
    const updated = await prisma.tourRequest.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.notes !== undefined
          ? { notes: parsed.data.notes }
          : {}),
      },
    });
    res.json({ lead: updated });
  } catch (err) {
    handleAdminError(res, err, "Failed to update lead");
  }
});

// --- Business Service Enquiries ---
const updateEnquirySchema = z.object({
  id: z.string().min(1),
  status: z.enum(["NEW", "CONTACTED", "CLOSED"]),
});

adminRouter.get("/admin/enquiries", async (req, res) => {
  try {
    await requireAdminSession(req);
    const q = String(req.query.q || "").trim();

    const enquiries = await prisma.tourRequest.findMany({
      where: {
        interestType: "BUSINESS_SERVICE",
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { preferredTime: { contains: q, mode: "insensitive" } },
                { message: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });

    res.json({ enquiries });
  } catch (err) {
    handleAdminError(res, err, "Failed to load enquiries");
  }
});

adminRouter.patch("/admin/enquiries", async (req, res) => {
  try {
    await requireAdminSession(req);
    const parsed = updateEnquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid enquiry update" });
      return;
    }

    const existing = await prisma.tourRequest.findUnique({
      where: { id: parsed.data.id },
      select: { id: true, interestType: true },
    });
    if (!existing || existing.interestType !== "BUSINESS_SERVICE") {
      res.status(404).json({ error: "Enquiry not found" });
      return;
    }

    const updated = await prisma.tourRequest.update({
      where: { id: parsed.data.id },
      data: { status: parsed.data.status },
    });

    res.json({ enquiry: updated });
  } catch (err) {
    handleAdminError(res, err, "Failed to update enquiry status");
  }
});

// --- Reports ---
adminRouter.get("/admin/reports", async (req, res) => {
  try {
    await requireAdminSession(req);
    const dateFrom =
      typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined;
    const dateTo =
      typeof req.query.dateTo === "string" ? req.query.dateTo : undefined;

    const fromDateObj = dateFrom
      ? new Date(`${dateFrom}T00:00:00+05:30`)
      : undefined;
    const toDateObj = dateTo ? new Date(`${dateTo}T23:59:59+05:30`) : undefined;

    const [invoices, paymentLogs] = await Promise.all([
      prisma.invoice.findMany({
        where:
          fromDateObj || toDateObj
            ? {
                issuedAt: {
                  ...(fromDateObj ? { gte: fromDateObj } : {}),
                  ...(toDateObj ? { lte: toDateObj } : {}),
                },
              }
            : undefined,
        include: {
          booking: {
            select: { bookingCode: true, status: true, paymentStatus: true },
          },
          subscription: { select: { subscriptionCode: true, status: true } },
        },
        orderBy: { issuedAt: "desc" },
        take: 300,
      }),
      prisma.paymentLog.findMany({
        where:
          fromDateObj || toDateObj
            ? {
                createdAt: {
                  ...(fromDateObj ? { gte: fromDateObj } : {}),
                  ...(toDateObj ? { lte: toDateObj } : {}),
                },
              }
            : undefined,
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    ]);

    const totals = invoices.reduce(
      (acc, inv) => {
        acc.taxablePaise += inv.subtotalPaise;
        acc.cgstPaise += inv.cgstPaise;
        acc.sgstPaise += inv.sgstPaise;
        acc.totalPaise += inv.totalPaise;
        return acc;
      },
      { taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, totalPaise: 0 }
    );

    res.json({ invoices, paymentLogs, totals });
  } catch (err) {
    handleAdminError(res, err, "Failed to load reports");
  }
});

// --- Settings ---
const updateSettingSchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
});

adminRouter.get("/admin/settings", async (req, res) => {
  try {
    await requireAdminSession(req);
    const [settings, reviews] = await Promise.all([
      prisma.siteSetting.findMany(),
      prisma.review.findMany({ orderBy: { createdAt: "desc" } }),
    ]);

    const map: Record<string, unknown> = {};
    for (const s of settings) {
      map[s.key] = s.value;
    }

    res.json({ settings: map, reviews });
  } catch (err) {
    handleAdminError(res, err, "Failed to load settings");
  }
});

adminRouter.put("/admin/settings", async (req, res) => {
  try {
    await requireAdminSession(req);
    if (req.body?.reviewId !== undefined) {
      const updatedReview = await prisma.review.update({
        where: { id: String(req.body.reviewId) },
        data: { isPublished: Boolean(req.body.isPublished) },
      });
      res.json({ review: updatedReview });
      return;
    }

    const parsed = updateSettingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid setting" });
      return;
    }

    const updated = await prisma.siteSetting.upsert({
      where: { key: parsed.data.key },
      update: { value: parsed.data.value as object },
      create: { key: parsed.data.key, value: parsed.data.value as object },
    });

    res.json({ setting: updated });
  } catch (err) {
    handleAdminError(res, err, "Failed to save setting");
  }
});

// --- Staff (OWNER only) ---
const createStaffSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().toLowerCase(),
  password: z.string().min(8),
  role: z.enum(["OWNER", "STAFF"]).default("STAFF"),
});

adminRouter.get("/admin/staff", async (req, res) => {
  try {
    await requireAdminSession(req, "OWNER");
    const staff = await prisma.adminUser.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    });
    res.json({ staff });
  } catch (err) {
    handleAdminError(res, err, "Failed to load staff");
  }
});

adminRouter.post("/admin/staff", async (req, res) => {
  try {
    await requireAdminSession(req, "OWNER");
    const parsed = createStaffSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid staff data",
      });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const created = await prisma.adminUser.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        role: parsed.data.role,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    res.json({ staff: created });
  } catch (err) {
    if (err instanceof Error && (err.message === "UNAUTHORIZED" || err.message === "FORBIDDEN")) {
      handleAdminError(res, err, "Staff error");
      return;
    }
    res.status(400).json({
      error: "Could not add staff (email may already exist)",
    });
  }
});

adminRouter.patch("/admin/staff", async (req, res) => {
  try {
    const me = await requireAdminSession(req, "OWNER");
    const id = String(req.body?.id || "");
    if (id === me.id && req.body?.isActive === false) {
      res.status(400).json({
        error: "You cannot deactivate your own owner account.",
      });
      return;
    }

    const updated = await prisma.adminUser.update({
      where: { id },
      data: {
        ...(req.body?.isActive !== undefined
          ? { isActive: Boolean(req.body.isActive) }
          : {}),
        ...(req.body?.role
          ? { role: req.body.role === "OWNER" ? "OWNER" : "STAFF" }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    res.json({ staff: updated });
  } catch (err) {
    handleAdminError(res, err, "Failed to update staff");
  }
});

// --- Owner Test Endpoints ---
adminRouter.post("/test-email", async (req, res) => {
  try {
    await requireAdminSession(req, "OWNER");

    const recipient = process.env.ADMIN_NOTIFICATION_EMAIL;
    if (!recipient) {
      res.status(503).json({ error: "Test email is not configured." });
      return;
    }

    await sendEmail({
      to: recipient,
      subject: "CoWorkMysore SMTP test",
      text: "Your CoWorkMysore Gmail SMTP configuration is working.",
    });

    res.json({
      success: true,
      message: "Test email sent to the configured admin address.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (error instanceof SmtpEmailError && error.code === "CONFIGURATION") {
      res.status(503).json({
        error: "SMTP configuration is incomplete or invalid.",
      });
      return;
    }

    console.error(
      "POST /api/test-email failed:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(502).json({
      error: "Test email could not be sent. Check server logs.",
    });
  }
});

adminRouter.post("/test-whatsapp", async (req, res) => {
  try {
    await requireAdminSession(req, "OWNER");

    if (process.env.ENABLE_WHATSAPP !== "true") {
      return res.status(503).json({
        success: false,
        error: "WhatsApp notifications are currently disabled.",
      });
    }

    const message = await sendWhatsAppText(
      "Hello! This is a test WhatsApp notification from CoWorkMysore. Your notification integration is working successfully."
    );

    res.json({
      success: true,
      sid: message.sid,
      status: message.status,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (error instanceof Error && error.message === "FORBIDDEN") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (error instanceof TwilioWhatsAppError) {
      if (error.kind === "SEND_FAILED") {
        console.error("POST /api/test-whatsapp failed:", {
          code: error.providerCode,
          status: error.providerStatus,
        });
        res.status(502).json({
          error: "Twilio could not send the test WhatsApp message.",
          ...(error.providerCode ? { twilioCode: error.providerCode } : {}),
        });
        return;
      }

      res.status(503).json({
        error: "Twilio WhatsApp configuration is incomplete or invalid.",
        ...getTwilioWhatsAppConfigurationDiagnostics({
          requireContentSid: false,
        }),
      });
      return;
    }

    console.error(
      "POST /api/test-whatsapp failed:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({ error: "Test WhatsApp message could not be sent." });
  }
});
