import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  Calendar,
  Download,
  LogOut,
  Plus,
  Settings,
  Tag,
  Users,
  Building2,
  Ban,
  FileText,
  Shield,
  Trash2,
  BadgeCheck,
  MessageSquare,
  Phone,
  Search,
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
import { getIstTodayString } from "@/lib/time";
import { apiFetch, apiUrl } from "@/lib/api";

export interface AdminSession { id: string; email: string; name: string; role: "OWNER" | "STAFF"; }

type AdminTab =
  | "overview"
  | "approvals"
  | "bookings"
  | "spaces"
  | "blocked"
  | "coupons"
  | "leads"
  | "enquiries"
  | "reports"
  | "content"
  | "staff";

interface AdminBookingRow {
  id: string;
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  seats: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  totalAmountPaise: number;
  status: string;
  source: string;
  space?: { name: string };
  invoice?: { invoiceNumber: string } | null;
}

interface AdminApprovalBooking {
  id: string;
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  totalAmountPaise: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  recurringGroupId: string | null;
  occurrencesCount: number;
  space: { name: string };
}

interface AdminMembershipApproval {
  id: string;
  subscriptionCode: string;
  startDate: string;
  endDate: string;
  totalAmountPaise: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  plan: { name: string };
}

interface AdminSpaceRow {
  id: string;
  name: string;
  capacity: number;
  hourlyRatePaise: number;
  halfDayRatePaise: number;
  fullDayRatePaise: number;
  peakMultiplier: number;
  openHour: number;
  closeHour: number;
  isActive: boolean;
}

interface AdminPlanRow {
  id: string;
  name: string;
  pricePaise: number;
  durationDays: number;
  isPopular: boolean;
  isActive: boolean;
}

interface AdminBlockedRow {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  isFullDay: boolean;
  reason: string;
  space?: { name: string } | null;
}

interface AdminCouponRow {
  id: string;
  code: string;
  description: string;
  usedCount: number;
  isActive: boolean;
}

interface AdminLeadRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  preferredDate: string;
  preferredTime: string;
  interestType: string;
  message: string | null;
  status: string;
}

interface AdminCustomerRow {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  company: string | null;
  _count?: { bookings: number; subscriptions: number };
}

interface AdminInvoiceRow {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerEmail: string;
  totalPaise: number;
}

interface AdminPaymentLogRow {
  id: string;
  event: string;
  razorpayPaymentId: string | null;
  razorpayOrderId: string | null;
  amountPaise: number;
  status: string;
}

interface AdminReviewRow {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  isPublished: boolean;
}

interface AdminStaffRow {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
}

interface HeroSetting {
  headline?: string;
  subheadline?: string;
  badge?: string;
}

interface PolicySetting {
  freeHoursBefore?: number;
  partialHoursBefore?: number;
  partialRefundPercent?: number;
  summary?: string;
}

export function AdminDashboardClient({ admin }: { admin: AdminSession }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [notice, setNotice] = useState("");

  // Overview
  const [kpis, setKpis] = useState({
    todaysBookingsCount: 0,
    todaysRevenuePaise: 0,
    totalConfirmedBookings: 0,
    totalRevenuePaise: 0,
    occupancyPercent: 0,
    newLeadsCount: 0,
  });
  const [recentBookings, setRecentBookings] = useState<AdminBookingRow[]>([]);

  // Bookings
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [approvalBookings, setApprovalBookings] = useState<AdminApprovalBooking[]>([]);
  const [approvalMemberships, setApprovalMemberships] = useState<AdminMembershipApproval[]>([]);
  const [bookingFilter, setBookingFilter] = useState("ALL");
  const [bookingSearch, setBookingSearch] = useState("");
  const [walkinOpen, setWalkinOpen] = useState(false);
  const [walkinForm, setWalkinForm] = useState({
    spaceId: "",
    bookingDate: getIstTodayString(),
    startTime: "10:00",
    endTime: "12:00",
    durationType: "HOURLY",
    seats: 1,
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    customerCompany: "",
    notes: "",
  });

  // Spaces & Plans
  const [spaces, setSpaces] = useState<AdminSpaceRow[]>([]);
  const [plans, setPlans] = useState<AdminPlanRow[]>([]);

  // Blocked slots
  const [blockedSlots, setBlockedSlots] = useState<AdminBlockedRow[]>([]);
  const [blockForm, setBlockForm] = useState({
    spaceId: "",
    date: getIstTodayString(),
    startTime: "09:00",
    endTime: "21:00",
    isFullDay: true,
    reason: "",
  });

  // Coupons
  const [coupons, setCoupons] = useState<AdminCouponRow[]>([]);
  const [couponForm, setCouponForm] = useState({
    code: "",
    description: "",
    discountType: "PERCENT",
    discountValue: 10,
    minOrderRupees: 400,
    maxDiscountRupees: 500,
  });

  // Leads & Customers
  const [leads, setLeads] = useState<AdminLeadRow[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);

  // Business Enquiries
  interface AdminEnquiryRow {
    id: string;
    name: string;
    phone: string;
    email: string;
    preferredTime: string;
    message?: string | null;
    status: "NEW" | "CONTACTED" | "CLOSED" | string;
    createdAt: string;
  }
  const [enquiries, setEnquiries] = useState<AdminEnquiryRow[]>([]);
  const [enquirySearch, setEnquirySearch] = useState("");

  // Reports
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [invoices, setInvoices] = useState<AdminInvoiceRow[]>([]);
  const [paymentLogs, setPaymentLogs] = useState<AdminPaymentLogRow[]>([]);
  const [reportTotals, setReportTotals] = useState({ totalPaise: 0 });

  // Content & Settings
  const [heroJson, setHeroJson] = useState<HeroSetting>({});
  const [policyJson, setPolicyJson] = useState<PolicySetting>({});
  const [faqsText, setFaqsText] = useState("[]");
  const [galleryText, setGalleryText] = useState("[]");
  const [holidaysText, setHolidaysText] = useState("");
  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);

  // Staff
  const [staffList, setStaffList] = useState<AdminStaffRow[]>([]);
  const [staffForm, setStaffForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "STAFF",
  });

  const loadOverview = useCallback(async () => {
    const res = await apiFetch("/api/admin/overview");
    if (res.ok) {
      const data = await res.json();
      setKpis(data.kpis);
      setRecentBookings(data.recentBookings || []);
    }
  }, []);

  const loadSpacesAndPlans = useCallback(async () => {
    const [spRes, plRes] = await Promise.all([
      apiFetch("/api/admin/spaces"),
      apiFetch("/api/admin/plans"),
    ]);
    if (spRes.ok) {
      const d = await spRes.json();
      setSpaces(d.spaces || []);
      if (d.spaces?.[0]?.id && !walkinForm.spaceId) {
        setWalkinForm((f) => ({ ...f, spaceId: d.spaces[0].id }));
      }
    }
    if (plRes.ok) {
      const d = await plRes.json();
      setPlans(d.plans || []);
    }
  }, [walkinForm.spaceId]);

  const loadBookings = useCallback(async () => {
    const params = new URLSearchParams({
      status: bookingFilter,
      ...(bookingSearch ? { q: bookingSearch } : {}),
    });
    const res = await apiFetch(`/api/admin/bookings?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setBookings(data.bookings || []);
    }
  }, [bookingFilter, bookingSearch]);

  const loadApprovals = useCallback(async () => {
    const res = await apiFetch("/api/admin/approvals");
    if (!res.ok) {
      setNotice("Could not load pending approvals.");
      return;
    }
    const data = await res.json();
    setApprovalBookings(data.bookings || []);
    setApprovalMemberships(data.memberships || []);
  }, []);

  const loadBlocked = useCallback(async () => {
    const res = await apiFetch("/api/admin/blocked-slots");
    if (res.ok) {
      const data = await res.json();
      setBlockedSlots(data.blockedSlots || []);
    }
  }, []);

  const loadCoupons = useCallback(async () => {
    const res = await apiFetch("/api/admin/coupons");
    if (res.ok) {
      const data = await res.json();
      setCoupons(data.coupons || []);
    }
  }, []);

  const loadLeads = useCallback(async () => {
    const res = await apiFetch("/api/admin/leads");
    if (res.ok) {
      const data = await res.json();
      setLeads(data.leads || []);
      setCustomers(data.customers || []);
    }
  }, []);

  const loadEnquiries = useCallback(async () => {
    const res = await apiFetch("/api/admin/enquiries");
    if (res.ok) {
      const data = await res.json();
      setEnquiries(data.enquiries || []);
    }
  }, []);

  const loadReports = useCallback(async () => {
    const params = new URLSearchParams();
    if (reportFrom) params.set("dateFrom", reportFrom);
    if (reportTo) params.set("dateTo", reportTo);
    const res = await apiFetch(`/api/admin/reports?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setInvoices(data.invoices || []);
      setPaymentLogs(data.paymentLogs || []);
      setReportTotals(data.totals || {});
    }
  }, [reportFrom, reportTo]);

  const loadSettings = useCallback(async () => {
    const res = await apiFetch("/api/admin/settings");
    if (res.ok) {
      const data = await res.json();
      setHeroJson(data.settings?.hero_content || {});
      setPolicyJson(data.settings?.cancellation_policy || {});
      setFaqsText(JSON.stringify(data.settings?.faqs || [], null, 2));
      setGalleryText(JSON.stringify(data.settings?.gallery || [], null, 2));
      setHolidaysText(
        ((data.settings?.working_hours?.holidays as string[]) || []).join(", ")
      );
      setReviews(data.reviews || []);
    }
  }, []);

  const loadStaff = useCallback(async () => {
    if (admin.role !== "OWNER") return;
    const res = await apiFetch("/api/admin/staff");
    if (res.ok) {
      const data = await res.json();
      setStaffList(data.staff || []);
    }
  }, [admin.role]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      void loadOverview();
      void loadSpacesAndPlans();
    });
    return () => {
      active = false;
    };
  }, [loadOverview, loadSpacesAndPlans]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (tab === "bookings") void loadBookings();
      if (tab === "approvals") void loadApprovals();
      if (tab === "blocked") void loadBlocked();
      if (tab === "coupons") void loadCoupons();
      if (tab === "leads") void loadLeads();
      if (tab === "enquiries") void loadEnquiries();
      if (tab === "reports") void loadReports();
      if (tab === "content") void loadSettings();
      if (tab === "staff") void loadStaff();
    });
    return () => {
      active = false;
    };
  }, [
    tab,
    loadBookings,
    loadApprovals,
    loadBlocked,
    loadCoupons,
    loadLeads,
    loadEnquiries,
    loadReports,
    loadSettings,
    loadStaff,
  ]);

  const handleLogout = async () => {
    await apiFetch("/api/admin/logout", { method: "POST" });
    navigate("/admin/login");
  };

  const handleWalkinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice("");
    const res = await apiFetch("/api/admin/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(walkinForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || "Failed to add walk-in booking");
      return;
    }
    setWalkinOpen(false);
    setNotice(`Walk-in booking ${data.booking.bookingCode} created.`);
    loadBookings();
    loadOverview();
  };

  const handleBookingAction = async (
    id: string,
    action: "CANCEL_AND_REFUND" | "MARK_COMPLETED",
    refundPercent = 100
  ) => {
    const res = await apiFetch("/api/admin/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, refundPercent }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || "Action failed");
      return;
    }
    setNotice("Booking updated.");
    loadBookings();
    loadOverview();
  };

  const handleApprovalAction = async (
    kind: "BOOKING" | "MEMBERSHIP",
    id: string,
    action: "APPROVE" | "REJECT_AND_REFUND"
  ) => {
    const res = await apiFetch("/api/admin/approvals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || "Could not update registration.");
      return;
    }
    setNotice(action === "APPROVE" ? "Registration approved." : "Registration rejected and refund initiated.");
    loadApprovals();
    loadBookings();
    loadOverview();
  };

  const handleUpdateSpace = async (space: AdminSpaceRow) => {
    const res = await apiFetch("/api/admin/spaces", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: space.id,
        name: space.name,
        capacity: Number(space.capacity),
        hourlyRatePaise: Number(space.hourlyRatePaise),
        halfDayRatePaise: Number(space.halfDayRatePaise),
        fullDayRatePaise: Number(space.fullDayRatePaise),
        peakMultiplier: Number(space.peakMultiplier),
        openHour: Number(space.openHour),
        closeHour: Number(space.closeHour),
        isActive: Boolean(space.isActive),
      }),
    });
    if (res.ok) setNotice(`Updated space: ${space.name}`);
  };

  const handleUpdatePlan = async (plan: AdminPlanRow) => {
    const res = await apiFetch("/api/admin/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: plan.id,
        name: plan.name,
        pricePaise: Number(plan.pricePaise),
        durationDays: Number(plan.durationDays),
        isPopular: Boolean(plan.isPopular),
        isActive: Boolean(plan.isActive),
      }),
    });
    if (res.ok) setNotice(`Updated plan: ${plan.name}`);
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/admin/blocked-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...blockForm,
        spaceId: blockForm.spaceId || null,
      }),
    });
    if (res.ok) {
      setBlockForm((f) => ({ ...f, reason: "" }));
      loadBlocked();
      setNotice("Slot blocked.");
    }
  };

  const handleDeleteBlock = async (id: string) => {
    await apiFetch(`/api/admin/blocked-slots?id=${id}`, { method: "DELETE" });
    loadBlocked();
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: couponForm.code,
        description: couponForm.description,
        discountType: couponForm.discountType,
        discountValue:
          couponForm.discountType === "PERCENT"
            ? Number(couponForm.discountValue)
            : Number(couponForm.discountValue) * 100,
        minOrderPaise: Number(couponForm.minOrderRupees) * 100,
        maxDiscountPaise: couponForm.maxDiscountRupees
          ? Number(couponForm.maxDiscountRupees) * 100
          : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || "Could not create coupon");
      return;
    }
    setCouponForm({
      code: "",
      description: "",
      discountType: "PERCENT",
      discountValue: 10,
      minOrderRupees: 400,
      maxDiscountRupees: 500,
    });
    loadCoupons();
    setNotice("Coupon created.");
  };

  const saveSetting = async (key: string, value: unknown) => {
    const res = await apiFetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value }),
    });
    if (res.ok) setNotice(`Saved setting: ${key}`);
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    ownerOnly?: boolean;
  }> = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "approvals", label: "Approvals", icon: BadgeCheck },
    { id: "bookings", label: "Bookings", icon: Calendar },
    { id: "spaces", label: "Rooms & Plans", icon: Building2 },
    { id: "blocked", label: "Blocked & Holidays", icon: Ban },
    { id: "coupons", label: "Coupons", icon: Tag },
    { id: "leads", label: "Leads & Customers", icon: Users },
    { id: "enquiries", label: "Enquiries", icon: MessageSquare },
    { id: "reports", label: "Payment Reports", icon: FileText },
    { id: "content", label: "Site Content & Reviews", icon: Settings },
    { id: "staff", label: "Staff & Roles", icon: Shield, ownerOnly: true },
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F2] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-[#172033] text-white p-5 flex flex-col justify-between shrink-0">
        <div className="space-y-6">
          <div>
            <p className="font-serif text-xl font-bold">
              CoWork<span className="text-[#F6B84A]">Mysore</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {admin.name} Â·{" "}
              <span className="text-[#F6B84A] font-semibold">{admin.role}</span>
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            {navItems
              .filter((n) => !n.ownerOnly || admin.role === "OWNER")
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    tab === item.id
                      ? "bg-[#F6B84A] text-[#172033] font-semibold"
                      : "text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </button>
              ))}
          </nav>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleLogout}
          className="mt-6 border-white/20 bg-white/5 text-white hover:bg-white/15"
        >
          <LogOut className="h-4 w-4" /> Sign Out
        </Button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 space-y-6 overflow-x-hidden">
        {notice && (
          <div className="rounded-xl border border-[#F6B84A] bg-white px-4 py-3 text-sm font-medium text-[#172033] flex justify-between items-center">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice("")}
              className="text-xs text-slate-400 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* OVERVIEW */}
        {tab === "overview" && (
          <div className="space-y-6">
            <h1 className="font-serif text-3xl font-bold text-[#172033]">
              Operations Overview
            </h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Todayâ€™s Bookings
                </p>
                <p className="mt-2 font-serif text-3xl font-bold text-[#172033]">
                  {kpis.todaysBookingsCount}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Today Rev: {formatInr(kpis.todaysRevenuePaise)}
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Total Revenue (Paid)
                </p>
                <p className="mt-2 font-serif text-3xl font-bold text-[#172033]">
                  {formatInr(kpis.totalRevenuePaise)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {kpis.totalConfirmedBookings} confirmed bookings
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Todayâ€™s Occupancy
                </p>
                <p className="mt-2 font-serif text-3xl font-bold text-[#E66A3C]">
                  {kpis.occupancyPercent}%
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Across Meeting Room & Hall
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  New Leads
                </p>
                <p className="mt-2 font-serif text-3xl font-bold text-[#172033]">
                  {kpis.newLeadsCount}
                </p>
                <p className="text-xs text-slate-500 mt-1">Awaiting follow-up</p>
              </Card>
            </div>

            <Card className="overflow-hidden">
              <div className="p-5 border-b border-[#EADDCF] flex justify-between items-center">
                <h2 className="font-serif text-xl font-bold text-[#172033]">
                  Recent Bookings
                </h2>
                <Button size="sm" variant="outline" onClick={() => setTab("bookings")}>
                  Manage All
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#FFF9F2] text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Space</th>
                      <th className="px-4 py-3">Date & Time</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EADDCF]">
                    {recentBookings.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-3 font-mono text-xs font-bold">
                          {b.bookingCode}
                        </td>
                        <td className="px-4 py-3">
                          <div>{b.customerName}</div>
                          <div className="text-xs text-slate-500">{b.customerPhone}</div>
                        </td>
                        <td className="px-4 py-3">{b.space?.name}</td>
                        <td className="px-4 py-3">
                          {b.bookingDate} ({b.startTime}â€“{b.endTime})
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {formatInr(b.totalAmountPaise)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={b.status === "CONFIRMED" ? "success" : "outline"}>
                            {b.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

        {tab === "approvals" && (
          <div className="space-y-8">
            <div>
              <h1 className="font-serif text-3xl font-bold text-[#172033]">
                Paid Registrations Awaiting Review
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Approve to confirm, or reject to initiate a full refund.
              </p>
            </div>

            <section className="space-y-4">
              <h2 className="font-serif text-xl font-bold text-[#172033]">
                Meeting-room bookings ({approvalBookings.length})
              </h2>
              {approvalBookings.length === 0 ? (
                <Card className="p-6 text-sm text-slate-500">
                  No paid room bookings awaiting review.
                </Card>
              ) : (
                approvalBookings.map((booking) => (
                  <Card
                    key={booking.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="font-mono text-xs font-bold text-[#E66A3C]">
                        {booking.bookingCode}
                      </p>
                      <h3 className="font-semibold text-[#172033]">
                        {booking.customerName} Â· {booking.space.name}
                      </h3>
                      <p className="text-sm text-slate-600">
                        {booking.customerEmail} Â· {booking.customerPhone}
                      </p>
                      <p className="text-sm text-slate-600">
                        {booking.bookingDate} Â· {booking.startTime}â€“{booking.endTime}
                        {booking.occurrencesCount > 1
                          ? ` Â· ${booking.occurrencesCount} recurring sessions`
                          : ""}
                      </p>
                      <p className="font-semibold text-[#172033]">
                        Paid: {formatInr(booking.totalAmountPaise, true)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() =>
                          handleApprovalAction("BOOKING", booking.id, "APPROVE")
                        }
                      >
                        Approve booking
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Reject this booking and initiate a full refund?"
                            )
                          ) {
                            handleApprovalAction(
                              "BOOKING",
                              booking.id,
                              "REJECT_AND_REFUND"
                            );
                          }
                        }}
                      >
                        Reject & refund
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </section>

            <section className="space-y-4">
              <h2 className="font-serif text-xl font-bold text-[#172033]">
                Coworking memberships ({approvalMemberships.length})
              </h2>
              {approvalMemberships.length === 0 ? (
                <Card className="p-6 text-sm text-slate-500">
                  No paid coworking registrations awaiting review.
                </Card>
              ) : (
                approvalMemberships.map((membership) => (
                  <Card
                    key={membership.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="font-mono text-xs font-bold text-[#E66A3C]">
                        {membership.subscriptionCode}
                      </p>
                      <h3 className="font-semibold text-[#172033]">
                        {membership.customerName} Â· {membership.plan.name}
                      </h3>
                      <p className="text-sm text-slate-600">
                        {membership.customerEmail} Â· {membership.customerPhone}
                      </p>
                      <p className="text-sm text-slate-600">
                        {membership.startDate} â€“ {membership.endDate}
                      </p>
                      <p className="font-semibold text-[#172033]">
                        Paid: {formatInr(membership.totalAmountPaise, true)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() =>
                          handleApprovalAction(
                            "MEMBERSHIP",
                            membership.id,
                            "APPROVE"
                          )
                        }
                      >
                        Approve membership
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Reject this membership and initiate a full refund?"
                            )
                          ) {
                            handleApprovalAction(
                              "MEMBERSHIP",
                              membership.id,
                              "REJECT_AND_REFUND"
                            );
                          }
                        }}
                      >
                        Reject & refund
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </section>
          </div>
        )}

        {/* BOOKINGS */}
        {tab === "bookings" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-serif text-3xl font-bold text-[#172033]">
                Bookings Management
              </h1>
              <div className="flex flex-wrap gap-2">
                <Button variant="gold" size="sm" onClick={() => setWalkinOpen(true)}>
                  <Plus className="h-4 w-4" /> Add Walk-in Booking
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={apiUrl("/api/admin/bookings/export")}>
                    <Download className="h-4 w-4" /> Export CSV
                  </a>
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Input
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                placeholder="Search code, name, email, phone..."
                className="max-w-xs"
              />
              <select
                value={bookingFilter}
                onChange={(e) => setBookingFilter(e.target.value)}
                className="h-10 rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
              <Button variant="outline" onClick={loadBookings}>
                Filter
              </Button>
            </div>

            <Card className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF9F2] text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Code / Source</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Space & Slot</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDCF]">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-bold">{b.bookingCode}</div>
                        <div className="text-[11px] text-slate-500">{b.source}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{b.customerName}</div>
                        <div className="text-xs text-slate-500">
                          {b.customerEmail} Â· {b.customerPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{b.space?.name}</div>
                        <div className="text-xs text-slate-500">
                          {b.bookingDate} Â· {b.startTime}â€“{b.endTime} ({b.seats} seat)
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {formatInr(b.totalAmountPaise)}
                        {b.invoice && (
                          <div>
                            <a
                              href={apiUrl(`/api/invoices/${b.invoice.invoiceNumber}/pdf`)}
                              className="text-[11px] text-[#E66A3C] underline"
                            >
                              {b.invoice.invoiceNumber}
                            </a>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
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
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {b.status === "CONFIRMED" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  handleBookingAction(b.id, "MARK_COMPLETED")
                                }
                              >
                                Complete
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      "Cancel booking & issue 100% Razorpay refund?"
                                    )
                                  ) {
                                    handleBookingAction(
                                      b.id,
                                      "CANCEL_AND_REFUND",
                                      100
                                    );
                                  }
                                }}
                              >
                                Refund 100%
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        )}

        {/* SPACES & PLANS */}
        {tab === "spaces" && (
          <div className="space-y-8">
            <h1 className="font-serif text-3xl font-bold text-[#172033]">
              Manage Rooms & Pricing Plans
            </h1>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {spaces.map((sp, idx) => (
                <Card key={sp.id} className="p-6 space-y-4">
                  <div className="flex justify-between items-center">
                    <h2 className="font-serif text-xl font-bold text-[#172033]">
                      {sp.name}
                    </h2>
                    <Badge variant={sp.isActive ? "success" : "outline"}>
                      {sp.isActive ? "Active" : "Paused"}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <Label>Capacity</Label>
                      <Input
                        type="number"
                        value={sp.capacity}
                        onChange={(e) => {
                          const copy = [...spaces];
                          copy[idx] = { ...sp, capacity: Number(e.target.value) };
                          setSpaces(copy);
                        }}
                      />
                    </div>
                    <div>
                      <Label>Hourly Rate (INR)</Label>
                      <Input
                        type="number"
                        value={Math.round(sp.hourlyRatePaise / 100)}
                        onChange={(e) => {
                          const copy = [...spaces];
                          copy[idx] = {
                            ...sp,
                            hourlyRatePaise: Number(e.target.value) * 100,
                          };
                          setSpaces(copy);
                        }}
                      />
                    </div>
                    <div>
                      <Label>Half-Day Rate (INR)</Label>
                      <Input
                        type="number"
                        value={Math.round(sp.halfDayRatePaise / 100)}
                        onChange={(e) => {
                          const copy = [...spaces];
                          copy[idx] = {
                            ...sp,
                            halfDayRatePaise: Number(e.target.value) * 100,
                          };
                          setSpaces(copy);
                        }}
                      />
                    </div>
                    <div>
                      <Label>Full-Day Rate (INR)</Label>
                      <Input
                        type="number"
                        value={Math.round(sp.fullDayRatePaise / 100)}
                        onChange={(e) => {
                          const copy = [...spaces];
                          copy[idx] = {
                            ...sp,
                            fullDayRatePaise: Number(e.target.value) * 100,
                          };
                          setSpaces(copy);
                        }}
                      />
                    </div>
                    <div>
                      <Label>Peak Multiplier (e.g. 1.0 or 1.2)</Label>
                      <Input
                        type="number"
                        step="0.05"
                        value={sp.peakMultiplier}
                        onChange={(e) => {
                          const copy = [...spaces];
                          copy[idx] = {
                            ...sp,
                            peakMultiplier: Number(e.target.value),
                          };
                          setSpaces(copy);
                        }}
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-2 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={sp.isActive}
                          onChange={(e) => {
                            const copy = [...spaces];
                            copy[idx] = { ...sp, isActive: e.target.checked };
                            setSpaces(copy);
                          }}
                        />
                        Bookable Online
                      </label>
                    </div>
                  </div>
                  <Button variant="gold" onClick={() => handleUpdateSpace(sp)}>
                    Save Space Changes
                  </Button>
                </Card>
              ))}
            </div>

            <h2 className="font-serif text-2xl font-bold text-[#172033]">
              Coworking Membership Plans
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {plans.map((pl, idx) => (
                <Card key={pl.id} className="p-5 space-y-3">
                  <h3 className="font-semibold text-[#172033]">{pl.name}</h3>
                  <div>
                    <Label>Price (INR)</Label>
                    <Input
                      type="number"
                      value={Math.round(pl.pricePaise / 100)}
                      onChange={(e) => {
                        const copy = [...plans];
                        copy[idx] = {
                          ...pl,
                          pricePaise: Number(e.target.value) * 100,
                        };
                        setPlans(copy);
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={pl.isActive}
                        onChange={(e) => {
                          const copy = [...plans];
                          copy[idx] = { ...pl, isActive: e.target.checked };
                          setPlans(copy);
                        }}
                      />
                      Active
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={pl.isPopular}
                        onChange={(e) => {
                          const copy = [...plans];
                          copy[idx] = { ...pl, isPopular: e.target.checked };
                          setPlans(copy);
                        }}
                      />
                      Featured
                    </label>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleUpdatePlan(pl)}
                  >
                    Save Plan
                  </Button>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* BLOCKED SLOTS & HOLIDAYS */}
        {tab === "blocked" && (
          <div className="space-y-6">
            <h1 className="font-serif text-3xl font-bold text-[#172033]">
              Blocked Slots & Holidays
            </h1>
            <Card className="p-6 max-w-2xl">
              <form onSubmit={handleAddBlock} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label>Space (or All Spaces)</Label>
                    <select
                      value={blockForm.spaceId}
                      onChange={(e) =>
                        setBlockForm({ ...blockForm, spaceId: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                    >
                      <option value="">All Spaces (Office Holiday)</option>
                      {spaces.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label>Date</Label>
                    <Input
                      type="date"
                      value={blockForm.date}
                      onChange={(e) =>
                        setBlockForm({ ...blockForm, date: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={blockForm.isFullDay}
                    onChange={(e) =>
                      setBlockForm({ ...blockForm, isFullDay: e.target.checked })
                    }
                  />
                  Block Full Day (9 AM â€“ 9 PM)
                </label>
                {!blockForm.isFullDay && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Start Time</Label>
                      <Input
                        type="time"
                        value={blockForm.startTime}
                        onChange={(e) =>
                          setBlockForm({ ...blockForm, startTime: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <Label>End Time</Label>
                      <Input
                        type="time"
                        value={blockForm.endTime}
                        onChange={(e) =>
                          setBlockForm({ ...blockForm, endTime: e.target.value })
                        }
                      />
                    </div>
                  </div>
                )}
                <div>
                  <Label>Reason</Label>
                  <Input
                    value={blockForm.reason}
                    onChange={(e) =>
                      setBlockForm({ ...blockForm, reason: e.target.value })
                    }
                    placeholder="Private event / Maintenance / Public holiday"
                    required
                  />
                </div>
                <Button type="submit" variant="gold">
                  Block Time Slot
                </Button>
              </form>
            </Card>

            <Card className="p-6 space-y-3">
              <h2 className="font-serif text-xl font-bold text-[#172033]">
                Active Blocks
              </h2>
              {blockedSlots.map((blk) => (
                <div
                  key={blk.id}
                  className="flex items-center justify-between border-b border-[#EADDCF] pb-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#172033]">
                      {blk.date} Â· {blk.space?.name || "Whole Office"} (
                      {blk.isFullDay ? "Full Day" : `${blk.startTime}â€“${blk.endTime}`})
                    </p>
                    <p className="text-xs text-slate-500">{blk.reason}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleDeleteBlock(blk.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* COUPONS */}
        {tab === "coupons" && (
          <div className="space-y-6">
            <h1 className="font-serif text-3xl font-bold text-[#172033]">
              Coupons & Promotions
            </h1>
            <Card className="p-6 max-w-2xl">
              <form onSubmit={handleAddCoupon} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label>Coupon Code</Label>
                    <Input
                      value={couponForm.code}
                      onChange={(e) =>
                        setCouponForm({
                          ...couponForm,
                          code: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="DASARA15"
                      required
                    />
                  </div>
                  <div>
                    <Label>Discount Type</Label>
                    <select
                      value={couponForm.discountType}
                      onChange={(e) =>
                        setCouponForm({
                          ...couponForm,
                          discountType: e.target.value,
                        })
                      }
                      className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                    >
                      <option value="PERCENT">Percentage (%)</option>
                      <option value="FLAT">Flat Discount (INR)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <Label>
                      Value ({couponForm.discountType === "PERCENT" ? "%" : "INR"})
                    </Label>
                    <Input
                      type="number"
                      value={couponForm.discountValue}
                      onChange={(e) =>
                        setCouponForm({
                          ...couponForm,
                          discountValue: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Min Order (INR)</Label>
                    <Input
                      type="number"
                      value={couponForm.minOrderRupees}
                      onChange={(e) =>
                        setCouponForm({
                          ...couponForm,
                          minOrderRupees: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Max Cap (INR)</Label>
                    <Input
                      type="number"
                      value={couponForm.maxDiscountRupees}
                      onChange={(e) =>
                        setCouponForm({
                          ...couponForm,
                          maxDiscountRupees: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
                <div>
                  <Label>Description</Label>
                  <Input
                    value={couponForm.description}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, description: e.target.value })
                    }
                    required
                  />
                </div>
                <Button type="submit" variant="gold">
                  Create Coupon
                </Button>
              </form>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {coupons.map((c) => (
                <Card key={c.id} className="p-5 flex justify-between items-center">
                  <div>
                    <p className="font-mono font-bold text-[#172033]">{c.code}</p>
                    <p className="text-xs text-slate-600">{c.description}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Used {c.usedCount} times
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={c.isActive ? "outline" : "gold"}
                    onClick={async () => {
                      await apiFetch("/api/admin/coupons", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
                      });
                      loadCoupons();
                    }}
                  >
                    {c.isActive ? "Disable" : "Enable"}
                  </Button>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* ENQUIRIES */}
        {tab === "enquiries" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="font-serif text-3xl font-bold text-[#172033]">
                  Enquiries
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Business address, GST, and Pvt Ltd registration enquiries
                  (newest first).
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={enquirySearch}
                  onChange={(e) => setEnquirySearch(e.target.value)}
                  placeholder="Search name, phone, email, service..."
                  className="pl-9"
                />
              </div>
            </div>

            <Card className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF9F2] text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">Date &amp; Time</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3 whitespace-nowrap">Phone</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Message</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDCF]">
                  {enquiries
                    .filter((enq) => {
                      const q = enquirySearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        enq.name.toLowerCase().includes(q) ||
                        enq.phone.toLowerCase().includes(q) ||
                        enq.email.toLowerCase().includes(q) ||
                        (enq.preferredTime || "").toLowerCase().includes(q) ||
                        (enq.message || "").toLowerCase().includes(q)
                      );
                    })
                    .map((enq) => {
                      const dt = new Date(enq.createdAt);
                      const dateTimeLabel = Number.isNaN(dt.getTime())
                        ? "-"
                        : dt.toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          });
                      const telDigits = enq.phone.replace(/[^\d+]/g, "");
                      const telHref = telDigits.startsWith("+")
                        ? `tel:${telDigits}`
                        : `tel:+91${telDigits.slice(-10)}`;

                      return (
                        <tr key={enq.id}>
                          <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                            {dateTimeLabel}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#172033]">
                            {enq.name}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <a
                              href={telHref}
                              className="inline-flex items-center gap-1.5 font-medium text-[#172033] hover:underline"
                            >
                              <Phone className="h-3.5 w-3.5 text-[#E8693A]" />
                              {enq.phone}
                            </a>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {enq.email}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="gold">{enq.preferredTime}</Badge>
                          </td>
                          <td className="px-4 py-3 max-w-xs text-xs text-slate-600">
                            {enq.message || "-"}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={
                                ["NEW", "CONTACTED", "CLOSED"].includes(
                                  enq.status
                                )
                                  ? enq.status
                                  : "NEW"
                              }
                              onChange={async (e) => {
                                await apiFetch("/api/admin/enquiries", {
                                  method: "PATCH",
                                  headers: {
                                    "Content-Type": "application/json",
                                  },
                                  body: JSON.stringify({
                                    id: enq.id,
                                    status: e.target.value,
                                  }),
                                });
                                void loadEnquiries();
                              }}
                              className="h-9 rounded-lg border border-[#DECDB7] bg-white px-2 text-xs font-semibold"
                            >
                              <option value="NEW">New</option>
                              <option value="CONTACTED">Contacted</option>
                              <option value="CLOSED">Closed</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  {enquiries.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-sm text-slate-500"
                      >
                        No business service enquiries yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Card>
          </div>
        )}

        {/* LEADS & CUSTOMERS */}
        {tab === "leads" && (
          <div className="space-y-8">
            <h1 className="font-serif text-3xl font-bold text-[#172033]">
              Leads &amp; Customers
            </h1>
            <Card className="overflow-x-auto">
              <div className="p-5 border-b border-[#EADDCF]">
                <h2 className="font-serif text-xl font-bold text-[#172033]">
                  Leads &amp; Inquiries
                </h2>
              </div>
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF9F2] text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Lead</th>
                    <th className="px-4 py-3">Visit / Interest</th>
                    <th className="px-4 py-3">Message</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDCF]">
                  {leads.map((lead) => (
                    <tr key={lead.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{lead.name}</div>
                        <div className="text-xs text-slate-500">
                          {lead.phone} Â· {lead.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{lead.preferredDate} Â· {lead.preferredTime}</div>
                        <div className="text-xs text-[#E66A3C]">{lead.interestType}</div>
                      </td>
                      <td className="px-4 py-3 max-w-xs text-xs text-slate-600">
                        {lead.message || "-"}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={lead.status}
                          onChange={async (e) => {
                            await apiFetch("/api/admin/leads", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                id: lead.id,
                                status: e.target.value,
                              }),
                            });
                            loadLeads();
                          }}
                          className="h-9 rounded-lg border border-[#DECDB7] bg-white px-2 text-xs font-semibold"
                        >
                          {["NEW", "CONTACTED", "SCHEDULED", "CONVERTED", "CLOSED"].map(
                            (st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            <Card className="overflow-x-auto">
              <div className="p-5 border-b border-[#EADDCF]">
                <h2 className="font-serif text-xl font-bold text-[#172033]">
                  Registered Customers ({customers.length})
                </h2>
              </div>
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF9F2] text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Bookings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDCF]">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-medium">{c.name || "-"}</td>
                      <td className="px-4 py-3 text-xs">
                        {c.email}
                        <div>{c.phone || "-"}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {c.company || "-"}
                      </td>
                      <td className="px-4 py-3">
                        {c._count?.bookings || 0} bookings Â·{" "}
                        {c._count?.subscriptions || 0} plans
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        )}

        {/* REPORTS */}
        {tab === "reports" && (
          <div className="space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <h1 className="font-serif text-3xl font-bold text-[#172033]">
                Payment Reports
              </h1>
              <Button asChild variant="outline" size="sm">
                <a
                  href={apiUrl(`/api/admin/bookings/export?dateFrom=${reportFrom}&dateTo=${reportTo}`)}
                >
                  <Download className="h-4 w-4" /> Export CSV
                </a>
              </Button>
            </div>

            <div className="flex flex-wrap gap-3 items-end">
              <div>
                <Label>From Date</Label>
                <Input
                  type="date"
                  value={reportFrom}
                  onChange={(e) => setReportFrom(e.target.value)}
                />
              </div>
              <div>
                <Label>To Date</Label>
                <Input
                  type="date"
                  value={reportTo}
                  onChange={(e) => setReportTo(e.target.value)}
                />
              </div>
              <Button variant="gold" onClick={loadReports}>
                Apply Filter
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <Card className="p-4">
                <p className="text-xs text-slate-500">Total Collected</p>
                <p className="text-xl font-bold text-[#E66A3C]">
                  {formatInr(reportTotals.totalPaise, true)}
                </p>
              </Card>
            </div>

            <Card className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF9F2] text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADDCF]">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div>{inv.customerName}</div>
                        <div className="text-xs text-slate-500">
                          {inv.customerEmail}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold">
                        {formatInr(inv.totalPaise, true)}
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={apiUrl(`/api/invoices/${inv.invoiceNumber}/pdf`)}
                          className="text-xs font-semibold text-[#E66A3C] underline"
                        >
                          Download
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            <Card className="p-5 space-y-2">
              <h2 className="font-serif text-lg font-bold text-[#172033]">
                Recent Razorpay Logs ({paymentLogs.length})
              </h2>
              <div className="text-xs space-y-1.5 text-slate-600">
                {paymentLogs.slice(0, 15).map((log) => (
                  <div key={log.id} className="flex justify-between border-b border-[#EADDCF] pb-1">
                    <span>
                      {log.event} Â· {log.razorpayPaymentId || log.razorpayOrderId}
                    </span>
                    <span className="font-semibold">
                      {formatInr(log.amountPaise, true)} ({log.status})
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* CONTENT & REVIEWS */}
        {tab === "content" && (
          <div className="space-y-6">
            <h1 className="font-serif text-3xl font-bold text-[#172033]">
              Site Content, Policies & Reviews
            </h1>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-6 space-y-4">
                <h2 className="font-serif text-xl font-bold text-[#172033]">
                  Hero Text
                </h2>
                <div>
                  <Label>Headline (English)</Label>
                  <Input
                    value={heroJson.headline || ""}
                    onChange={(e) =>
                      setHeroJson({ ...heroJson, headline: e.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Subheadline (English)</Label>
                  <Textarea
                    value={heroJson.subheadline || ""}
                    onChange={(e) =>
                      setHeroJson({ ...heroJson, subheadline: e.target.value })
                    }
                  />
                </div>
                <Button
                  variant="gold"
                  onClick={() => saveSetting("hero_content", heroJson)}
                >
                  Save Hero Text
                </Button>
              </Card>

              <Card className="p-6 space-y-4">
                <h2 className="font-serif text-xl font-bold text-[#172033]">
                  Cancellation Policy & Holidays
                </h2>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Free Hrs Before</Label>
                    <Input
                      type="number"
                      value={policyJson.freeHoursBefore ?? 24}
                      onChange={(e) =>
                        setPolicyJson({
                          ...policyJson,
                          freeHoursBefore: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Partial Hrs Before</Label>
                    <Input
                      type="number"
                      value={policyJson.partialHoursBefore ?? 4}
                      onChange={(e) =>
                        setPolicyJson({
                          ...policyJson,
                          partialHoursBefore: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div>
                    <Label>Partial Refund %</Label>
                    <Input
                      type="number"
                      value={policyJson.partialRefundPercent ?? 50}
                      onChange={(e) =>
                        setPolicyJson({
                          ...policyJson,
                          partialRefundPercent: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
                <Button
                  variant="gold"
                  onClick={() => saveSetting("cancellation_policy", policyJson)}
                >
                  Save Policy
                </Button>

                <div className="pt-3 border-t border-[#EADDCF] space-y-2">
                  <Label>Closed Holidays (comma-separated YYYY-MM-DD)</Label>
                  <Input
                    value={holidaysText}
                    onChange={(e) => setHolidaysText(e.target.value)}
                    placeholder="2026-10-20, 2026-11-01"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const holidays = holidaysText
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean);
                      saveSetting("working_hours", {
                        openHour: 9,
                        closeHour: 21,
                        days: "Monday to Sunday",
                        holidays,
                      });
                    }}
                  >
                    Save Holidays
                  </Button>
                </div>
              </Card>

              <Card className="p-6 space-y-3">
                <h2 className="font-serif text-xl font-bold text-[#172033]">
                  FAQs (JSON)
                </h2>
                <Textarea
                  rows={8}
                  className="font-mono text-xs"
                  value={faqsText}
                  onChange={(e) => setFaqsText(e.target.value)}
                />
                <Button
                  variant="outline"
                  onClick={() => {
                    try {
                      saveSetting("faqs", JSON.parse(faqsText));
                    } catch {
                      setNotice("Invalid JSON in FAQs");
                    }
                  }}
                >
                  Save FAQs
                </Button>
              </Card>

              <Card className="p-6 space-y-3">
                <h2 className="font-serif text-xl font-bold text-[#172033]">
                  Gallery Items (JSON)
                </h2>
                <Textarea
                  rows={8}
                  className="font-mono text-xs"
                  value={galleryText}
                  onChange={(e) => setGalleryText(e.target.value)}
                />
                <Button
                  variant="outline"
                  onClick={() => {
                    try {
                      saveSetting("gallery", JSON.parse(galleryText));
                    } catch {
                      setNotice("Invalid JSON in Gallery");
                    }
                  }}
                >
                  Save Gallery
                </Button>
              </Card>
            </div>

            <Card className="p-6 space-y-3">
              <h2 className="font-serif text-xl font-bold text-[#172033]">
                Customer Reviews & Testimonials
              </h2>
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="flex items-center justify-between border-b border-[#EADDCF] pb-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      {rev.authorName} ({rev.rating}â˜…)
                    </p>
                    <p className="text-xs text-slate-600">{rev.comment}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={rev.isPublished ? "outline" : "gold"}
                    onClick={async () => {
                      await apiFetch("/api/admin/settings", {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          reviewId: rev.id,
                          isPublished: !rev.isPublished,
                        }),
                      });
                      loadSettings();
                    }}
                  >
                    {rev.isPublished ? "Unpublish" : "Publish"}
                  </Button>
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* STAFF */}
        {tab === "staff" && admin.role === "OWNER" && (
          <div className="space-y-6">
            <h1 className="font-serif text-3xl font-bold text-[#172033]">
              Owner & Staff Accounts
            </h1>
            <Card className="p-6 max-w-xl">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiFetch("/api/admin/staff", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(staffForm),
                  });
                  if (res.ok) {
                    setStaffForm({
                      name: "",
                      email: "",
                      password: "",
                      role: "STAFF",
                    });
                    loadStaff();
                    setNotice("Staff member added.");
                  }
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Name</Label>
                    <Input
                      value={staffForm.name}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, name: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <Label>Role</Label>
                    <select
                      value={staffForm.role}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, role: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                    >
                      <option value="STAFF">STAFF</option>
                      <option value="OWNER">OWNER</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={staffForm.email}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, email: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div>
                    <Label>Password (8+ chars)</Label>
                    <Input
                      type="password"
                      value={staffForm.password}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, password: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
                <Button type="submit" variant="gold">
                  Add Team Member
                </Button>
              </form>
            </Card>

            <Card className="p-6 space-y-3">
              {staffList.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between border-b border-[#EADDCF] pb-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      {st.name} <Badge variant="gold">{st.role}</Badge>
                    </p>
                    <p className="text-xs text-slate-500">{st.email}</p>
                  </div>
                  {st.id !== admin.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await apiFetch("/api/admin/staff", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            id: st.id,
                            isActive: !st.isActive,
                          }),
                        });
                        loadStaff();
                      }}
                    >
                      {st.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  )}
                </div>
              ))}
            </Card>
          </div>
        )}
      </main>

      {/* Walk-in Booking Modal */}
      {walkinOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <Card className="w-full max-w-lg p-6 space-y-4">
            <h3 className="font-serif text-2xl font-bold text-[#172033]">
              Add Walk-In Booking
            </h3>
            <form onSubmit={handleWalkinSubmit} className="space-y-3">
              <div>
                <Label>Space</Label>
                <select
                  value={walkinForm.spaceId}
                  onChange={(e) =>
                    setWalkinForm({ ...walkinForm, spaceId: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                >
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Date</Label>
                  <Input
                    type="date"
                    value={walkinForm.bookingDate}
                    onChange={(e) =>
                      setWalkinForm({ ...walkinForm, bookingDate: e.target.value })
                    }
                    required
                  />
                </div>
                <div>
                  <Label>Start</Label>
                  <Input
                    type="time"
                    value={walkinForm.startTime}
                    onChange={(e) =>
                      setWalkinForm({ ...walkinForm, startTime: e.target.value })
                    }
                    required
                  />
                </div>
                <div>
                  <Label>End</Label>
                  <Input
                    type="time"
                    value={walkinForm.endTime}
                    onChange={(e) =>
                      setWalkinForm({ ...walkinForm, endTime: e.target.value })
                    }
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Customer Name</Label>
                  <Input
                    value={walkinForm.customerName}
                    onChange={(e) =>
                      setWalkinForm({ ...walkinForm, customerName: e.target.value })
                    }
                    required
                  />
                </div>
                <div>
                  <Label>Phone</Label>
                  <Input
                    value={walkinForm.customerPhone}
                    onChange={(e) =>
                      setWalkinForm({
                        ...walkinForm,
                        customerPhone: e.target.value,
                      })
                    }
                    required
                  />
                </div>
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  value={walkinForm.customerEmail}
                  onChange={(e) =>
                    setWalkinForm({
                      ...walkinForm,
                      customerEmail: e.target.value,
                    })
                  }
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setWalkinOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="gold">
                  Create Walk-In Booking
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

