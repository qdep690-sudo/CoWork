import { BUSINESS_INFO } from "@/lib/constants";

export function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-6 text-sm leading-relaxed text-slate-700">
      <h1 className="font-serif text-4xl font-bold text-[#172033]">
        Privacy Policy
      </h1>
      <p className="text-xs text-slate-500">
        Last Updated: December 2026 · {BUSINESS_INFO.brand} (
        {BUSINESS_INFO.domain})
      </p>
      <p>
        {BUSINESS_INFO.brand} respects your privacy and is committed to
        protecting personal data shared when booking coworking desks, meeting
        rooms, or plans at our facility in Saraswathipuram, Mysuru.
      </p>
      <h2 className="font-serif text-xl font-bold text-[#172033] pt-2">
        1. Information We Collect
      </h2>
      <p>
        We collect your name, email address, phone number, and optional company
        name solely to process bookings, issue payment receipts, send booking
        confirmations/reminders, and coordinate facility access.
      </p>
      <h2 className="font-serif text-xl font-bold text-[#172033] pt-2">
        2. Payment Security
      </h2>
      <p>
        All online payments are processed securely by Razorpay. CoWorkMysore
        does not store your card numbers, UPI PINs, or banking credentials on
        its servers.
      </p>
      <h2 className="font-serif text-xl font-bold text-[#172033] pt-2">
        3. Contact &amp; Data Requests
      </h2>
      <p>
        To update or delete your account details, call or WhatsApp{" "}
        {BUSINESS_INFO.phoneDisplay} or visit {BUSINESS_INFO.address}.
      </p>
    </div>
  );
}
