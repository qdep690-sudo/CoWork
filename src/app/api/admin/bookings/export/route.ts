import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

function csvEscape(val: string | number | null | undefined): string {
  const str = val == null ? "" : String(val);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: Request) {
  try {
    await requireAdminSession();
    const { searchParams } = new URL(req.url);
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    const bookings = await prisma.booking.findMany({
      where: {
        status: { not: "EXPIRED" },
        ...(dateFrom || dateTo
          ? {
              bookingDate: {
                ...(dateFrom ? { gte: dateFrom } : {}),
                ...(dateTo ? { lte: dateTo } : {}),
              },
            }
          : {}),
      },
      include: { space: true, invoice: true },
      orderBy: [{ bookingDate: "desc" }, { createdAt: "desc" }],
    });

    const header = [
      "Booking Code",
      "Invoice Number",
      "Space",
      "Date",
      "Start Time",
      "End Time",
      "Seats",
      "Customer Name",
      "Email",
      "Phone",
      "Company",
      "Total (INR)",
      "Status",
      "Payment Status",
      "Source",
      "Razorpay Payment ID",
    ];

    const rows = bookings.map((b) => [
      b.bookingCode,
      b.invoice?.invoiceNumber || "",
      b.space.name,
      b.bookingDate,
      b.startTime,
      b.endTime,
      b.seats,
      b.customerName,
      b.customerEmail,
      b.customerPhone,
      b.customerCompany || "",
      (b.totalAmountPaise / 100).toFixed(2),
      b.status,
      b.paymentStatus,
      b.source,
      b.razorpayPaymentId || "",
    ]);

    const csv = [header, ...rows]
      .map((line) => line.map(csvEscape).join(","))
      .join("\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="coworkmysore-bookings.csv"`,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
