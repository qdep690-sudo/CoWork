import React, { useState } from "react";
import { Calendar, CheckCircle2, Clock, MapPin } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Input,
  Label,
  Textarea,
} from "@/components/ui/primitives";
import { BUSINESS_INFO } from "@/lib/constants";
import { getIstTodayString } from "@/lib/time";
import { apiFetch } from "@/lib/api";

export function BookTourPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [preferredDate, setPreferredDate] = useState(getIstTodayString());
  const [preferredTime, setPreferredTime] = useState("11:00 AM");
  const [interestType, setInterestType] = useState("DEDICATED_DESK");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await apiFetch("/api/tours", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          company,
          preferredDate,
          preferredTime,
          interestType,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to book tour");
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-5">
          <Badge variant="gold">Visit Us in Saraswathipuram</Badge>
          <h1 className="font-serif text-4xl font-bold text-[#172033]">
            Schedule a Guided Space Tour
          </h1>
          <p className="text-slate-600 text-sm leading-relaxed">
            Experience our coworking counter, test our fiber Wi-Fi, and inspect
            the 7-seater meeting room before committing to a monthly pass.
          </p>
          <Card className="p-5 space-y-3 text-sm bg-[#FFF9F2]">
            <p className="flex items-start gap-2.5 text-[#172033]">
              <MapPin className="h-4 w-4 text-[#E66A3C] shrink-0 mt-0.5" />
              <span>{BUSINESS_INFO.address}</span>
            </p>
            <p className="flex items-center gap-2.5 text-[#172033]">
              <Clock className="h-4 w-4 text-[#E66A3C] shrink-0" />
              <span>{BUSINESS_INFO.hoursDisplay}</span>
            </p>
          </Card>
        </div>

        <Card className="lg:col-span-7 p-6 sm:p-8">
          {submitted ? (
            <div className="text-center py-8 space-y-4">
              <div className="mx-auto h-12 w-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="font-serif text-2xl font-bold text-[#172033]">
                Tour Request Confirmed!
              </h2>
              <p className="text-sm text-slate-600">
                We’ve notified our Saraswathipuram team about your visit on{" "}
                <strong>{preferredDate}</strong> at{" "}
                <strong>{preferredTime}</strong>. Need immediate assistance?
                Call {BUSINESS_INFO.phoneDisplay}.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Full Name *</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <Label>Phone / WhatsApp *</Label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    placeholder="+91 98455 40209"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Email *</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="you@company.com"
                  />
                </div>
                <div>
                  <Label>Company (Optional)</Label>
                  <Input
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Company or team"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <Label>Preferred Date *</Label>
                  <Input
                    type="date"
                    min={getIstTodayString()}
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label>Preferred Time *</Label>
                  <select
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                  >
                    {[
                      "10:00 AM",
                      "11:00 AM",
                      "12:00 PM",
                      "02:00 PM",
                      "04:00 PM",
                      "06:00 PM",
                    ].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Interested In</Label>
                  <select
                    value={interestType}
                    onChange={(e) => setInterestType(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                  >
                    <option value="HOT_DESK">Hot Desk</option>
                    <option value="DEDICATED_DESK">Dedicated Desk</option>
                    <option value="MEETING_ROOM">7-Seater Meeting Room</option>
                    <option value="PRIVATE_CABIN">Team Retainer</option>
                  </select>
                </div>
              </div>

              <div>
                <Label>Questions or Requirements</Label>
                <Textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Team size, preferred start date, or specific needs..."
                />
              </div>

              {error && <p className="text-xs text-red-600">{error}</p>}

              <Button
                type="submit"
                variant="gold"
                size="lg"
                className="w-full"
                disabled={submitting}
              >
                <Calendar className="h-4 w-4" />
                {submitting ? "Submitting..." : "Confirm Tour Visit"}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
