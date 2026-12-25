import { Resend } from "resend";
import { BUSINESS_INFO } from "./constants";
import { formatInr } from "./utils";
import { formatDateDisplay, formatTime12h } from "./time";
import { sendEmail, SmtpEmailError } from "./smtp-email";

function getResend(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || apiKey === "re_xxxxxxxxxxxxxx") return null;
  return new Resend(apiKey);
}

const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL || "CoWorkMysore <bookings@coworkmysore.com>";

function getOwnerEmail(): string {
  return process.env.CONTACT_EMAIL || "owner@coworkmysore.com";
}

export async function sendEmailSafe(params: {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const resend = getResend();
  if (!resend) {
    console.warn("[Email skipped - RESEND_API_KEY missing]", params.subject);
    return { sent: false, error: "RESEND_API_KEY not configured" };
  }

  try {
    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: params.to,
      subject: params.subject,
      html: params.html,
      replyTo: params.replyTo,
    });
    if (error) {
      console.error("[Resend error]", error);
      return { sent: false, error: error.message };
    }
    return { sent: true };
  } catch (err) {
    console.error("[Email exception]", err);
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Email send failed",
    };
  }
}

export async function sendOtpEmail(email: string, code: string): Promise<{ sent: boolean; error?: string }> {
  const html = `
    <div style="font-family: Georgia, serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #FAF8F5; color: #0F1E36; border: 1px solid #E5DCCB; border-radius: 12px;">
      <h2 style="margin: 0 0 8px; color: #0F1E36;">CoWorkMysore Sign-In Code</h2>
      <p style="font-family: sans-serif; font-size: 14px; color: #475569;">Use the one-time verification code below to access your CoWorkMysore account. It expires in 10 minutes.</p>
      <div style="margin: 24px 0; padding: 16px; background: #0F1E36; color: #D4A853; font-family: monospace; font-size: 32px; letter-spacing: 8px; text-align: center; border-radius: 8px; font-weight: bold;">
        ${code}
      </div>
      <p style="font-family: sans-serif; font-size: 12px; color: #64748B;">${BUSINESS_INFO.shortAddress} · ${BUSINESS_INFO.phoneDisplay}</p>
    </div>
  `;
  const text = `Your CoWorkMysore sign-in code is ${code}. It expires in 10 minutes.`;

  try {
    await sendEmail({
      to: email,
      subject: `${code} is your CoWorkMysore login code`,
      html,
      text,
    });
    return { sent: true };
  } catch (err) {
    const message =
      err instanceof SmtpEmailError
        ? `${err.code}: ${err.message}`
        : err instanceof Error
        ? err.message
        : "SMTP send failed";
    console.error("[OTP SMTP error]", message);
    return { sent: false, error: message };
  }
}

export async function sendBookingConfirmationEmail(params: {
  bookingCode: string;
  invoiceNumber: string;
  spaceName: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  totalAmountPaise: number;
}, options: { sendCustomerEmail?: boolean } = {}) {
  const appUrl = BUSINESS_INFO.url;
  const confirmUrl = `${appUrl}/booking/confirmation/${params.bookingCode}`;
  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #FFFFFF; color: #0F1E36; border: 1px solid #E5DCCB; border-radius: 12px;">
      <div style="border-bottom: 2px solid #D4A853; padding-bottom: 12px; margin-bottom: 16px;">
        <h1 style="font-family: Georgia, serif; margin: 0; font-size: 24px; color: #0F1E36;">Payment Received — Awaiting Review</h1>
        <p style="margin: 4px 0 0; color: #B67B43; font-size: 13px; font-weight: 600;">Booking ID: ${params.bookingCode} · Invoice: ${params.invoiceNumber}</p>
      </div>
      <p>Hello <strong>${params.customerName}</strong>,</p>
      <p>Your payment is received. Our team will review your booking and send a confirmation shortly.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #FAF8F5; border-radius: 8px;">
        <tr><td style="padding: 10px; border-bottom: 1px solid #E5DCCB;"><strong>Space</strong></td><td style="padding: 10px; border-bottom: 1px solid #E5DCCB;">${params.spaceName}</td></tr>
        <tr><td style="padding: 10px; border-bottom: 1px solid #E5DCCB;"><strong>Date</strong></td><td style="padding: 10px; border-bottom: 1px solid #E5DCCB;">${formatDateDisplay(params.bookingDate)}</td></tr>
        <tr><td style="padding: 10px; border-bottom: 1px solid #E5DCCB;"><strong>Time</strong></td><td style="padding: 10px; border-bottom: 1px solid #E5DCCB;">${formatTime12h(params.startTime)} – ${formatTime12h(params.endTime)} IST</td></tr>
        <tr><td style="padding: 10px; border-bottom: 1px solid #E5DCCB;"><strong>Amount Paid</strong></td><td style="padding: 10px; border-bottom: 1px solid #E5DCCB;"><strong>${formatInr(params.totalAmountPaise, true)}</strong></td></tr>
        <tr><td style="padding: 10px;"><strong>Address</strong></td><td style="padding: 10px;">${BUSINESS_INFO.address}</td></tr>
      </table>
      <p><a href="${confirmUrl}" style="display: inline-block; background: #0F1E36; color: #FFFFFF; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">View Booking & Payment Receipt</a></p>
      <p style="font-size: 12px; color: #64748B; margin-top: 20px;">Need help? Call or WhatsApp us on ${BUSINESS_INFO.phoneDisplay}.</p>
    </div>
  `;

  if (options.sendCustomerEmail !== false) {
    await sendEmailSafe({
      to: params.customerEmail,
      subject: `Payment received — booking awaiting review (${params.bookingCode})`,
      html,
    });
  }

  await sendEmailSafe({
    to: getOwnerEmail(),
    subject: `[New Booking] ${params.bookingCode} — ${params.customerName} (${formatInr(params.totalAmountPaise)})`,
    html: `<p>Payment received for booking by ${params.customerName} (${params.customerPhone}, ${params.customerEmail}) for ${params.spaceName} on ${params.bookingDate} (${params.startTime}–${params.endTime}). Admin review is required. Amount: ${formatInr(params.totalAmountPaise, true)}.</p>`,
  });
}

export async function sendPlanConfirmationEmail(params: {
  subscriptionCode: string;
  invoiceNumber: string;
  planName: string;
  startDate: string;
  endDate: string;
  customerName: string;
  customerEmail: string;
  totalAmountPaise: number;
}) {
  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #E5DCCB; border-radius: 12px;">
      <h2 style="font-family: Georgia, serif; color: #0F1E36;">Welcome to CoWorkMysore!</h2>
      <p>Hi <strong>${params.customerName}</strong>, your payment is received and your coworking registration is awaiting admin review.</p>
      <ul>
        <li><strong>Plan:</strong> ${params.planName}</li>
        <li><strong>Membership ID:</strong> ${params.subscriptionCode}</li>
        <li><strong>Invoice Number:</strong> ${params.invoiceNumber}</li>
        <li><strong>Valid From:</strong> ${formatDateDisplay(params.startDate)} to ${formatDateDisplay(params.endDate)}</li>
        <li><strong>Paid:</strong> ${formatInr(params.totalAmountPaise, true)}</li>
      </ul>
      <p>Your membership will start once our team approves it. Your payment receipt is available from <a href="${BUSINESS_INFO.url}/account">My Account</a>.</p>
      <p style="font-size: 12px; color: #64748B;">${BUSINESS_INFO.address} · ${BUSINESS_INFO.phoneDisplay}</p>
    </div>
  `;

  await sendEmailSafe({
    to: params.customerEmail,
    subject: `Payment received — coworking registration awaiting review (${params.subscriptionCode})`,
    html,
  });

  await sendEmailSafe({
    to: getOwnerEmail(),
    subject: `[Coworking Registration] ${params.subscriptionCode} — ${params.planName} (${params.customerName})`,
    html: `<p>Payment received for ${params.customerName}'s ${params.planName} registration (${params.subscriptionCode}). Admin review is required.</p>`,
  });
}

export async function sendRegistrationDecisionEmail(params: {
  customerName: string;
  customerEmail: string;
  referenceCode: string;
  offering: string;
  approved: boolean;
  refundPaise?: number;
}) {
  const heading = params.approved
    ? "Your registration is approved"
    : "Your registration was not approved";
  const outcome = params.approved
    ? `Your ${params.offering} is approved. We look forward to welcoming you.`
    : `A refund of ${formatInr(params.refundPaise || 0, true)} has been initiated to your original payment method.`;

  return sendEmailSafe({
    to: params.customerEmail,
    subject: `${heading} — ${params.referenceCode}`,
    html: `<div style="font-family: sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #E5DCCB; border-radius: 12px;"><h2 style="font-family: Georgia, serif; color: #172033;">${heading}</h2><p>Hi ${params.customerName},</p><p>Your ${params.offering} (${params.referenceCode}) was ${params.approved ? "approved" : "not approved"}.</p><p>${outcome}</p><p>Questions? Contact us on ${BUSINESS_INFO.phoneDisplay}.</p></div>`,
  });
}

export async function sendCancellationEmail(params: {
  bookingCode: string;
  customerName: string;
  customerEmail: string;
  spaceName: string;
  bookingDate: string;
  refundPaise: number;
  tierLabel: string;
}) {
  const html = `
    <div style="font-family: sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #E5DCCB; border-radius: 12px;">
      <h2 style="font-family: Georgia, serif; color: #0F1E36;">Booking Cancelled — ${params.bookingCode}</h2>
      <p>Hi ${params.customerName}, your booking for <strong>${params.spaceName}</strong> on ${formatDateDisplay(params.bookingDate)} has been cancelled.</p>
      <p><strong>Policy Applied:</strong> ${params.tierLabel}</p>
      <p><strong>Refund Amount:</strong> ${formatInr(params.refundPaise, true)} ${params.refundPaise > 0 ? "(initiated via Razorpay; reflects in 5–7 business days)" : ""}</p>
      <p style="font-size: 12px; color: #64748B;">Questions? Contact us on ${BUSINESS_INFO.phoneDisplay}.</p>
    </div>
  `;

  return sendEmailSafe({
    to: params.customerEmail,
    subject: `Booking Cancelled: ${params.bookingCode}`,
    html,
  });
}

export async function sendBookingReminderEmail(params: {
  bookingCode: string;
  customerName: string;
  customerEmail: string;
  spaceName: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
}) {
  const html = `
    <div style="font-family: sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #E5DCCB; border-radius: 12px;">
      <h2 style="font-family: Georgia, serif; color: #0F1E36;">Reminder: Upcoming Booking at CoWorkMysore</h2>
      <p>Hi ${params.customerName}, looking forward to hosting you soon!</p>
      <p><strong>Space:</strong> ${params.spaceName}<br/>
      <strong>Date:</strong> ${formatDateDisplay(params.bookingDate)}<br/>
      <strong>Time:</strong> ${formatTime12h(params.startTime)} – ${formatTime12h(params.endTime)} IST<br/>
      <strong>Address:</strong> ${BUSINESS_INFO.address}</p>
      <p>Need directions or AV help? Call/WhatsApp ${BUSINESS_INFO.phoneDisplay}.</p>
    </div>
  `;

  return sendEmailSafe({
    to: params.customerEmail,
    subject: `Reminder: ${params.spaceName} at ${formatTime12h(params.startTime)} (${params.bookingCode})`,
    html,
  });
}

export async function sendOwnerLeadAlert(params: {
  kind: "Tour Request" | "Contact Inquiry";
  name: string;
  email: string;
  phone: string;
  details: string;
}) {
  return sendEmailSafe({
    to: getOwnerEmail(),
    replyTo: params.email,
    subject: `[CoWorkMysore ${params.kind}] from ${params.name}`,
    html: `
      <div style="font-family: sans-serif; padding: 16px;">
        <h3>New ${params.kind}</h3>
        <p><strong>Name:</strong> ${params.name}</p>
        <p><strong>Email:</strong> ${params.email}</p>
        <p><strong>Phone:</strong> ${params.phone}</p>
        <p><strong>Details:</strong><br/>${params.details.replace(/\n/g, "<br/>")}</p>
      </div>
    `,
  });
}
