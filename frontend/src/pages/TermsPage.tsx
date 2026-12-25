import { BUSINESS_INFO } from "@/lib/constants";

export function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-6 text-sm leading-relaxed text-slate-700">
      <h1 className="font-serif text-4xl font-bold text-[#172033]">
        Terms of Service
      </h1>
      <p className="text-xs text-slate-500">
        {BUSINESS_INFO.brand} · {BUSINESS_INFO.address}
      </p>
      <h2 className="font-serif text-xl font-bold text-[#172033] pt-2">
        1. Facility Access &amp; Hours
      </h2>
      <p>
        CoWorkMysore operates Monday through Sunday from 9:00 AM to 9:00 PM IST.
        Bookings and passes are valid only for the reserved space, date, and
        time window.
      </p>
      <h2 className="font-serif text-xl font-bold text-[#172033] pt-2">
        2. Pricing &amp; Receipts
      </h2>
      <p>
        All listed prices are in Indian Rupees (INR). Valid payment receipts are
        issued upon confirmed payment.
      </p>
      <h2 className="font-serif text-xl font-bold text-[#172033] pt-2">
        3. Code of Conduct
      </h2>
      <p>
        Members and meeting guests must maintain a respectful, professional
        environment, refrain from damaging furniture or AV equipment, and
        comply with building security policies at Suma Arcade.
      </p>
    </div>
  );
}
