import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  MessageCircle,
  Calendar,
  MapPin,
  Phone,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatInr } from "@/lib/utils";
import { formatDateDisplay, formatTime12h } from "@/lib/time";
import { BUSINESS_INFO } from "@/lib/constants";
import { apiFetch, apiUrl } from "@/lib/api";

interface ConfirmationBooking {
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  status: string;
  customerName: string;
  customerEmail: string;
  totalAmountPaise: number;
  razorpayPaymentId?: string | null;
  space: { name: string };
  invoice?: { invoiceNumber: string } | null;
}

export function BookingConfirmationPage() {
  const { code } = useParams<{ code: string }>();
  const [booking, setBooking] = useState<ConfirmationBooking | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) return;
    let active = true;
    apiFetch(`/api/public/booking-confirmation/${encodeURIComponent(code)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        setBooking(data?.booking || null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center text-slate-500">
        Loading booking confirmation...
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h1 className="font-serif text-3xl font-bold text-[#172033]">
          Booking Not Found
        </h1>
        <Button asChild variant="gold">
          <Link to="/book">Make a Booking</Link>
        </Button>
      </div>
    );
  }

  const shareText = encodeURIComponent(
    `Booked ${booking.space.name} at CoWorkMysore (Saraswathipuram, Mysuru) on ${formatDateDisplay(
      booking.bookingDate
    )} from ${formatTime12h(booking.startTime)} to ${formatTime12h(
      booking.endTime
    )}. Booking ID: ${booking.bookingCode}`
  );
  const whatsappShareUrl = `https://wa.me/?text=${shareText}`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <Card className="p-6 sm:p-10 space-y-6 border-2 border-emerald-200">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="h-14 w-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <Badge
            variant={
              booking.status === "PENDING_APPROVAL" ? "warning" : "success"
            }
          >
            {booking.status === "PENDING_APPROVAL"
              ? "Payment received · Awaiting review"
              : `Booking ${booking.status}`}
          </Badge>
          <h1 className="font-serif text-3xl font-bold text-[#172033]">
            Thank You, {booking.customerName}!
          </h1>
          <div className="rounded-xl bg-[#FFF9F2] border border-[#F6B84B]/60 px-4 py-3 text-sm font-semibold text-[#172033]">
            Booking received. Please call us on {BUSINESS_INFO.phoneShort} to
            confirm
          </div>
          <Button asChild variant="gold" size="lg">
            <a href={BUSINESS_INFO.phoneHref}>
              <Phone className="h-4 w-4" />
              Call {BUSINESS_INFO.phoneShort}
            </a>
          </Button>
          <p className="text-sm text-slate-600">
            Booking updates sent to{" "}
            <strong className="text-[#172033]">{booking.customerEmail}</strong>.
          </p>
        </div>

        <div className="rounded-2xl bg-[#FFF9F2] border border-[#EADDCF] p-5 space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Booking Code</span>
            <span className="font-mono font-bold text-[#172033]">
              {booking.bookingCode}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Space</span>
            <span className="font-semibold text-[#172033]">
              {booking.space.name}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Date &amp; Time</span>
            <span className="font-semibold text-[#172033]">
              {formatDateDisplay(booking.bookingDate)} ·{" "}
              {formatTime12h(booking.startTime)} –{" "}
              {formatTime12h(booking.endTime)} IST
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Amount Paid</span>
            <span className="font-bold text-[#172033]">
              {formatInr(booking.totalAmountPaise, true)}
            </span>
          </div>
          {booking.razorpayPaymentId && (
            <div className="flex justify-between">
              <span className="text-slate-500">Razorpay Payment ID</span>
              <span className="font-mono text-xs">
                {booking.razorpayPaymentId}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-start gap-2.5 text-sm text-slate-600 bg-white rounded-xl border border-[#EADDCF] p-4">
          <MapPin className="h-4 w-4 text-[#E66A3C] shrink-0 mt-0.5" />
          <span>{BUSINESS_INFO.address}</span>
        </div>

        <div className="flex flex-wrap gap-3 justify-center pt-2">
          {booking.invoice && (
            <Button asChild variant="gold">
              <a
                href={apiUrl(
                  `/api/invoices/${booking.invoice.invoiceNumber}/pdf`
                )}
              >
                <Download className="h-4 w-4" />
                Download Payment Receipt (PDF)
              </a>
            </Button>
          )}
          <Button asChild variant="outline">
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              Share on WhatsApp
            </a>
          </Button>
          <Button asChild variant="gold">
            <Link to="/book">
              <Calendar className="h-4 w-4" />
              Book now
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
