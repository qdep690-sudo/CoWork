import type { Metadata } from "next";
import { getCancellationPolicy } from "@/lib/settings";
import { BUSINESS_INFO } from "@/lib/constants";
import { Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Refund and Cancellation Policy",
  description:
    "CoWorkMysore refund and cancellation policy for meeting rooms and coworking plans.",
};

export default async function RefundPolicyPage() {
  const policy = await getCancellationPolicy();

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-6 text-sm leading-relaxed text-slate-700">
      <h1 className="font-serif text-4xl font-bold text-[#172033]">
        Refund & Cancellation Policy
      </h1>
      <p className="text-xs text-slate-500">
        {BUSINESS_INFO.brand} · {BUSINESS_INFO.domain}
      </p>

      <Card className="p-6 bg-[#FFF9F2] space-y-3">
        <h2 className="font-serif text-xl font-bold text-[#172033]">
          Room & Desk Booking Cancellations
        </h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>{policy.freeHoursBefore}+ Hours Before Slot:</strong> 100%
            full refund (free cancellation).
          </li>
          <li>
            <strong>
              {policy.partialHoursBefore} to {policy.freeHoursBefore} Hours Before
              Slot:
            </strong>{" "}
            {policy.partialRefundPercent}% refund of the paid booking amount.
          </li>
          <li>
            <strong>Within {policy.partialHoursBefore} Hours of Slot:</strong>{" "}
            No refund (0%).
          </li>
        </ul>
      </Card>

      <h2 className="font-serif text-xl font-bold text-[#172033] pt-2">
        Refund Processing Timeline
      </h2>
      <p>
        Approved refunds are initiated immediately via the Razorpay Refund API
        to your original payment method (UPI, Card, Netbanking, or Wallet).
        Depending on your bank or UPI provider, funds typically reflect within
        5–7 business days.
      </p>

      <h2 className="font-serif text-xl font-bold text-[#172033] pt-2">
        Rescheduling & Support
      </h2>
      <p>
        Confirmed bookings can also be rescheduled from{" "}
        <strong>My Account</strong> at least {policy.partialHoursBefore} hours
        prior to the booking start time, subject to live slot availability. For
        assistance, call or WhatsApp {BUSINESS_INFO.phoneDisplay}.
      </p>
    </div>
  );
}
