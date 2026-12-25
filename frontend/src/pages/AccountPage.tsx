import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Calendar,
  Download,
  LogOut,
  Mail,
  RefreshCw,
  Star,
  User,
  XCircle,
  CheckCircle2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Input,
  Label,
  Textarea,
} from "@/components/ui/primitives";
import { formatInr } from "@/lib/utils";
import { formatDateDisplay, formatTime12h, getIstTodayString } from "@/lib/time";
import { useAuth } from "@/lib/app-context";
import { apiFetch, apiUrl } from "@/lib/api";

interface BookingRow {
  id: string;
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  seats: number;
  totalAmountPaise: number;
  status: string;
  paymentStatus: string;
  refundAmountPaise: number;
  space: { name: string; slug: string };
  invoice: { invoiceNumber: string } | null;
  review: { id: string; rating: number } | null;
}

interface SubscriptionRow {
  id: string;
  subscriptionCode: string;
  startDate: string;
  endDate: string;
  totalAmountPaise: number;
  status: string;
  plan: { name: string; billingCycle: string };
  invoice: { invoiceNumber: string } | null;
}

export function AccountPage() {
  const { user, status, refreshSession, logout } = useAuth();
  const navigate = useNavigate();

  const [loginEmail, setLoginEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState<"bookings" | "plans" | "profile">("bookings");
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState("");

  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileCompany, setProfileCompany] = useState("");

  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRow | null>(
    null
  );
  const [newDate, setNewDate] = useState(getIstTodayString());
  const [newStartTime, setNewStartTime] = useState("10:00");

  const [reviewTarget, setReviewTarget] = useState<BookingRow | null>(null);
  const [rating, setRating] = useState(5);
  const [authorRole, setAuthorRole] = useState("");
  const [reviewComment, setReviewComment] = useState("");

  const loadAccount = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await apiFetch("/api/account");
      if (!res.ok) return;
      const data = await res.json();
      setBookings(data.bookings || []);
      setSubscriptions(data.subscriptions || []);
      if (data.user) {
        setProfileName(data.user.name || "");
        setProfilePhone(data.user.phone || "");
        setProfileCompany(data.user.company || "");
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAccount();
    });
    return () => {
      active = false;
    };
  }, [status, loadAccount]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");
    try {
      const res = await apiFetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send code");
      setOtpSent(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Could not send code");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");
    try {
      const res = await apiFetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid or expired verification code.");
      }
      await refreshSession();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "Invalid or expired verification code."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCancelBooking = async (code: string) => {
    if (
      !window.confirm(
        "Cancel this booking? Refunds follow our cancellation policy (100% if 24h+ notice, 50% if 4–24h notice)."
      )
    ) {
      return;
    }
    setFeedback("");
    const res = await apiFetch(`/api/bookings/${code}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Cancelled from My Account" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Could not cancel booking");
    } else {
      setFeedback(
        `Booking ${code} cancelled. ${data.tierLabel} (${formatInr(
          data.refundPaise,
          true
        )}).`
      );
      void loadAccount();
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setFeedback("");
    const res = await apiFetch(
      `/api/bookings/${rescheduleTarget.bookingCode}/reschedule`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newDate, newStartTime }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Could not reschedule");
    } else {
      setFeedback(
        `Rescheduled ${rescheduleTarget.bookingCode} to ${newDate} at ${formatTime12h(
          newStartTime
        )}.`
      );
      setRescheduleTarget(null);
      void loadAccount();
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    const res = await apiFetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingCode: reviewTarget.bookingCode,
        rating,
        authorRole,
        comment: reviewComment,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Could not submit review");
    } else {
      setFeedback("Thank you! Your review has been published.");
      setReviewTarget(null);
      setReviewComment("");
      void loadAccount();
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: profileName,
        phone: profilePhone,
        company: profileCompany,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Failed to update profile");
    } else {
      setFeedback("Profile updated successfully.");
      await refreshSession();
    }
  };

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center text-slate-500">
        Loading account...
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <Card className="p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5 text-center">
            <Badge variant="gold">Customer Portal</Badge>
            <h1 className="font-serif text-3xl font-bold text-[#172033]">
              Sign In to My Account
            </h1>
            <p className="text-xs text-slate-600">
              Manage bookings, download payment receipts, or reschedule slots.
            </p>
          </div>

          {!otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <Label>Email Address</Label>
                <Input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </div>
              {authError && (
                <p className="text-xs text-red-600">{authError}</p>
              )}
              <Button
                type="submit"
                variant="gold"
                className="w-full"
                disabled={authLoading}
              >
                <Mail className="h-4 w-4" />
                {authLoading ? "Sending Code..." : "Send 6-Digit Email OTP"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <p className="text-xs text-slate-600">
                Enter the 6-digit code sent to <strong>{loginEmail}</strong>.
              </p>
              <div>
                <Label>6-Digit Verification Code</Label>
                <Input
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  maxLength={6}
                  required
                />
              </div>
              {authError && (
                <p className="text-xs text-red-600">{authError}</p>
              )}
              <Button
                type="submit"
                variant="gold"
                className="w-full"
                disabled={authLoading}
              >
                {authLoading ? "Verifying..." : "Verify & Sign In"}
              </Button>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="w-full text-xs text-slate-500 hover:underline cursor-pointer"
              >
                Use a different email
              </button>
            </form>
          )}

          <div className="relative py-2">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[#EADDCF]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-slate-400">Or</span>
            </div>
          </div>

          <Button asChild variant="outline" className="w-full">
            <a href={apiUrl("/api/auth/google")}>Continue with Google</a>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="gold">Member Account</Badge>
          <h1 className="mt-1 font-serif text-3xl font-bold text-[#172033]">
            Welcome, {user?.name || user?.email}
          </h1>
          <p className="text-xs text-slate-500">{user?.email}</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="gold" size="sm">
            <Link to="/book">New Booking</Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await logout();
              navigate("/");
            }}
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#FFF9F2] border border-[#F6B84A] px-4 py-3 text-sm text-[#172033] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="flex gap-2 border-b border-[#EADDCF] pb-3">
        {[
          { id: "bookings", label: `Bookings (${bookings.length})` },
          { id: "plans", label: `Memberships (${subscriptions.length})` },
          { id: "profile", label: "Profile" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() =>
              setTab(item.id as "bookings" | "plans" | "profile")
            }
            className={`rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${
              tab === item.id
                ? "bg-[#172033] text-white"
                : "text-slate-600 hover:bg-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loadingData ? (
        <p className="text-sm text-slate-500">Loading your records...</p>
      ) : tab === "bookings" ? (
        <div className="space-y-4">
          {bookings.length === 0 ? (
            <Card className="p-8 text-center space-y-3">
              <p className="text-slate-600">You don’t have any bookings yet.</p>
              <Button asChild variant="gold">
                <Link to="/book">Book a Room or Desk</Link>
              </Button>
            </Card>
          ) : (
            bookings.map((b) => (
              <Card
                key={b.id}
                className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#E66A3C]">
                      {b.bookingCode}
                    </span>
                    <Badge
                      variant={
                        b.status === "CONFIRMED" || b.status === "COMPLETED"
                          ? "success"
                          : b.status === "CANCELLED"
                          ? "destructive"
                          : "warning"
                      }
                    >
                      {b.status}
                    </Badge>
                    <Badge variant="outline">{b.paymentStatus}</Badge>
                  </div>
                  <h3 className="font-serif text-xl font-bold text-[#172033]">
                    {b.space.name}
                  </h3>
                  <p className="text-sm text-slate-600 flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#E66A3C]" />
                    {formatDateDisplay(b.bookingDate)} ·{" "}
                    {formatTime12h(b.startTime)} – {formatTime12h(b.endTime)}{" "}
                    IST
                  </p>
                  <p className="text-sm font-semibold text-[#172033]">
                    Paid: {formatInr(b.totalAmountPaise, true)}
                    {b.refundAmountPaise > 0 && (
                      <span className="ml-2 text-xs text-emerald-700">
                        (Refunded: {formatInr(b.refundAmountPaise, true)})
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {b.invoice && (
                    <Button asChild size="sm" variant="outline">
                      <a
                        href={apiUrl(
                          `/api/invoices/${b.invoice.invoiceNumber}/pdf`
                        )}
                      >
                        <Download className="h-3.5 w-3.5" /> Receipt (PDF)
                      </a>
                    </Button>
                  )}
                  {b.status === "CONFIRMED" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRescheduleTarget(b);
                          setNewDate(b.bookingDate);
                          setNewStartTime(b.startTime);
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Reschedule
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleCancelBooking(b.bookingCode)}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </Button>
                    </>
                  )}
                  {(b.status === "CONFIRMED" || b.status === "COMPLETED") &&
                    !b.review && (
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() => setReviewTarget(b)}
                      >
                        <Star className="h-3.5 w-3.5" /> Leave Review
                      </Button>
                    )}
                </div>
              </Card>
            ))
          )}
        </div>
      ) : tab === "plans" ? (
        <div className="space-y-4">
          {subscriptions.length === 0 ? (
            <Card className="p-8 text-center space-y-3">
              <p className="text-slate-600">
                No active coworking plans yet.
              </p>
              <Button asChild variant="gold">
                <Link to="/plans">Explore Plans</Link>
              </Button>
            </Card>
          ) : (
            subscriptions.map((s) => (
              <Card
                key={s.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#E66A3C]">
                      {s.subscriptionCode}
                    </span>
                    <Badge
                      variant={s.status === "ACTIVE" ? "success" : "warning"}
                    >
                      {s.status}
                    </Badge>
                  </div>
                  <h3 className="font-serif text-xl font-bold text-[#172033]">
                    {s.plan.name}
                  </h3>
                  <p className="text-sm text-slate-600">
                    Valid: {formatDateDisplay(s.startDate)} to{" "}
                    {formatDateDisplay(s.endDate)} ·{" "}
                    {formatInr(s.totalAmountPaise, true)}
                  </p>
                </div>
                {s.invoice && (
                  <Button asChild size="sm" variant="outline">
                    <a
                      href={apiUrl(
                        `/api/invoices/${s.invoice.invoiceNumber}/pdf`
                      )}
                    >
                      <Download className="h-3.5 w-3.5" /> Receipt (PDF)
                    </a>
                  </Button>
                )}
              </Card>
            ))
          )}
        </div>
      ) : (
        <Card className="p-6 max-w-xl">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <h2 className="font-serif text-2xl font-bold text-[#172033] flex items-center gap-2">
              <User className="h-5 w-5 text-[#E66A3C]" /> Profile Details
            </h2>
            <div>
              <Label>Full Name</Label>
              <Input
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                required
              />
            </div>
            <div>
              <Label>Phone / WhatsApp</Label>
              <Input
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
              />
            </div>
            <div>
              <Label>Company Name</Label>
              <Input
                value={profileCompany}
                onChange={(e) => setProfileCompany(e.target.value)}
              />
            </div>
            <Button type="submit" variant="gold">
              Save Changes
            </Button>
          </form>
        </Card>
      )}

      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#172033]">
              Reschedule {rescheduleTarget.bookingCode}
            </h3>
            <form onSubmit={handleReschedule} className="space-y-4">
              <div>
                <Label>New Date</Label>
                <Input
                  type="date"
                  min={getIstTodayString()}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label>New Start Time</Label>
                <select
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 9).map((h) => {
                    const val = `${String(h).padStart(2, "0")}:00`;
                    return (
                      <option key={val} value={val}>
                        {formatTime12h(val)}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRescheduleTarget(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="gold">
                  Confirm Reschedule
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-[#172033]">
              Rate Your Experience
            </h3>
            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div>
                <Label>Rating (1–5)</Label>
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} Star{r > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Your Role / Company (Optional)</Label>
                <Input
                  value={authorRole}
                  onChange={(e) => setAuthorRole(e.target.value)}
                  placeholder="Founder / Consultant"
                />
              </div>
              <div>
                <Label>Review</Label>
                <Textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  required
                  placeholder="How was the room, Wi-Fi, and hospitality?"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReviewTarget(null)}
                >
                  Close
                </Button>
                <Button type="submit" variant="gold">
                  Submit Review
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
