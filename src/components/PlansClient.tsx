"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Check, Sparkles, ArrowRight, ShieldCheck, X } from "lucide-react";
import { Badge, Button, Card, Input, Label } from "./ui/primitives";
import { formatInr } from "@/lib/utils";
import { getIstTodayString } from "@/lib/time";
import { openRazorpayCheckout } from "@/lib/use-razorpay";

interface PlanItem {
  id: string;
  slug: string;
  name: string;
  nameKn: string;
  category: "HOT_DESK" | "DEDICATED_DESK" | "PRIVATE_CABIN";
  billingCycle: "DAILY" | "WEEKLY" | "MONTHLY";
  durationDays: number;
  pricePaise: number;
  description: string;
  descriptionKn: string;
  features: unknown;
  isPopular: boolean;
}

export function PlansClient({
  plans,
  initialSelectedSlug,
}: {
  plans: PlanItem[];
  initialSelectedSlug?: string;
}) {
  const { data: session } = useSession();
  const router = useRouter();

  const [selectedPlan, setSelectedPlan] = useState<PlanItem | null>(
    plans.find((p) => p.slug === initialSelectedSlug) || null
  );
  const [startDate, setStartDate] = useState(getIstTodayString());
  const [name, setName] = useState(session?.user?.name || "");
  const [email, setEmail] = useState(session?.user?.email || "");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRegisterAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setError("");
    setLoading(true);

    try {
      const orderRes = await fetch("/api/plans/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planSlug: selectedPlan.slug,
          startDate,
          customerName: name,
          customerEmail: email,
          customerPhone: phone,
          customerCompany: company,
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        throw new Error(orderData.error || "Could not start payment");
      }

      await openRazorpayCheckout({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: "CoWorkMysore",
        description: `${selectedPlan.name} (${orderData.subscriptionCode})`,
        order_id: orderData.orderId,
        prefill: { name, email, contact: phone },
        theme: { color: "#172033" },
        handler: async (response) => {
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...response,
              kind: "PLAN",
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            setError(verifyData.error || "Payment verification failed");
            setLoading(false);
            return;
          }
          router.push(
            `/account?subscribed=${encodeURIComponent(
              verifyData.subscriptionCode
            )}`
          );
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
      setLoading(false);
    }
  };

  const finalAmount = selectedPlan?.pricePaise ?? 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-14">
      <div className="max-w-3xl space-y-3">
        <Badge variant="gold">14+ seats · Mysuru city centre</Badge>
        <h1 className="font-serif text-4xl sm:text-5xl font-bold text-[#172033]">
          Your monthly place to focus
        </h1>
        <p className="text-slate-600 text-base sm:text-lg">
          Join the 14+ seat coworking hall for ₹999 per month. Pay online, then
          our team will review your registration and confirm your membership.
        </p>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {plans.map((plan) => {
          const features = Array.isArray(plan.features)
            ? (plan.features as string[])
            : [];
          return (
            <Card
              key={plan.id}
              className={`p-6 sm:p-7 flex flex-col justify-between ${
                plan.isPopular
                  ? "border-2 border-[#F6B84A] ring-4 ring-[#F6B84A]/10"
                  : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#E66A3C]">
                    {plan.category.replace("_", " ")} · {plan.billingCycle}
                  </span>
                  {plan.isPopular && (
                    <Badge variant="gold">
                      <Sparkles className="h-3 w-3 mr-1" /> Popular
                    </Badge>
                  )}
                </div>
                <h2 className="mt-2 font-serif text-2xl font-bold text-[#172033]">
                  {plan.name}
                </h2>
                <p className="mt-3 text-3xl font-bold text-[#172033]">
                  {formatInr(plan.pricePaise)}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    / month
                  </span>
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  {plan.description}
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-[#EADDCF] pt-4">
                  {features.map((f) => (
                    <li
                      key={f}
                      className="flex items-start gap-2 text-sm text-slate-700"
                    >
                      <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                type="button"
                variant={plan.isPopular ? "gold" : "default"}
                className="mt-6 w-full"
                onClick={() => {
                  setSelectedPlan(plan);
                  setError("");
                }}
              >
                Join & Pay
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Card>
          );
        })}
      </div>

      {/* Registration & Razorpay Checkout Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <Card className="w-full max-w-lg p-6 sm:p-8 relative my-8">
            <button
              type="button"
              onClick={() => setSelectedPlan(null)}
              aria-label="Close registration modal"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-5">
              <Badge variant="gold">Plan Registration</Badge>
              <h3 className="mt-2 font-serif text-2xl font-bold text-[#172033]">
                {selectedPlan.name}
              </h3>
              <p className="text-sm text-slate-600">
                {selectedPlan.durationDays} days access ·{" "}
                {formatInr(selectedPlan.pricePaise)} total
              </p>
            </div>

            <form onSubmit={handleRegisterAndPay} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Start Date</Label>
                  <Input
                    type="date"
                    min={getIstTodayString()}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label>Full Name</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Email Address</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    required
                  />
                </div>
                <div>
                  <Label>Phone / WhatsApp</Label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98455 40209"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Company (Optional)</Label>
                  <Input
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Company name"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#FFF9F2] p-4 border border-[#EADDCF] text-sm space-y-1">
                <div className="flex justify-between text-base font-bold text-[#172033]">
                  <span>Total</span>
                  <span>{formatInr(finalAmount, true)}</span>
                </div>
                <p className="pt-2 text-xs text-slate-600">
                  Payment is collected now. Membership starts after admin approval;
                  rejected registrations are refunded.
                </p>
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                variant="gold"
                size="lg"
                className="w-full"
                disabled={loading}
              >
                <ShieldCheck className="h-4 w-4" />
                {loading
                  ? "Opening Razorpay..."
                  : `Pay ${formatInr(finalAmount)} & Register`}
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
