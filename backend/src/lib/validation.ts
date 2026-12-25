import { z } from "zod";

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)");

export const timeStringSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Invalid time format (HH:mm)");

export const phoneSchema = z
  .string()
  .trim()
  .min(10, "Enter a valid 10-digit phone number")
  .max(15, "Phone number is too long")
  .regex(/^[+\d\s-]+$/, "Invalid phone number");

export const mobile10Schema = z
  .string()
  .trim()
  .regex(/^\d{10}$/, "Enter a valid 10-digit mobile number");

export const createBookingOrderSchema = z.object({
  spaceSlug: z.string().min(1),
  bookingDate: dateStringSchema,
  startTime: timeStringSchema,
  endTime: timeStringSchema,
  durationType: z.enum(["HOURLY", "HALF_DAY", "FULL_DAY"]),
  seats: z.number().int().min(1).max(20).default(1),
  isRecurring: z.boolean().default(false),
  recurringWeeks: z.number().int().min(1).max(12).default(1),
  addons: z
    .array(
      z.object({
        slug: z.string().min(1),
        qty: z.number().int().min(1).max(20),
      })
    )
    .default([]),
  couponCode: z.string().trim().toUpperCase().optional().or(z.literal("")),
  customerName: z.string().trim().min(2, "Name is required").max(100),
  customerEmail: z
    .string()
    .trim()
    .email("Valid email is required")
    .toLowerCase()
    .optional()
    .or(z.literal("")),
  customerPhone: mobile10Schema,
  whatsappOptIn: z.boolean().default(false),
  customerCompany: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export const createPlanOrderSchema = z.object({
  planSlug: z.string().min(1),
  startDate: dateStringSchema,
  couponCode: z.string().trim().toUpperCase().optional().or(z.literal("")),
  customerName: z.string().trim().min(2, "Name is required").max(100),
  customerEmail: z.string().trim().email("Valid email is required").toLowerCase(),
  customerPhone: phoneSchema,
  customerCompany: z.string().trim().max(120).optional().or(z.literal("")),
});

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
  kind: z.enum(["BOOKING", "PLAN"]).default("BOOKING"),
});

export const tourRequestSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  phone: phoneSchema,
  company: z.string().trim().max(120).optional().or(z.literal("")),
  preferredDate: dateStringSchema,
  preferredTime: z.string().trim().min(2).max(40),
  interestType: z
    .enum([
      "MEETING_ROOM",
      "HOT_DESK",
      "DEDICATED_DESK",
      "PRIVATE_CABIN",
      "GENERAL",
    ])
    .default("GENERAL"),
  message: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const contactFormSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  email: z
    .string()
    .trim()
    .email("Valid email is required")
    .toLowerCase()
    .optional()
    .or(z.literal("")),
  phone: mobile10Schema,
  subject: z.string().trim().max(150).optional().or(z.literal("")),
  message: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const reviewSchema = z.object({
  bookingCode: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  authorRole: z.string().trim().max(80).optional().or(z.literal("")),
  comment: z.string().trim().min(10, "Please share at least 10 characters").max(600),
});

export const sendOtpSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: phoneSchema.optional().or(z.literal("")),
  company: z.string().trim().max(120).optional().or(z.literal("")),
});
