import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  try {
    await requireAdminSession();
    const { searchParams } = new URL(req.url);
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    const fromDateObj = dateFrom ? new Date(`${dateFrom}T00:00:00+05:30`) : undefined;
    const toDateObj = dateTo ? new Date(`${dateTo}T23:59:59+05:30`) : undefined;

    const [invoices, paymentLogs] = await Promise.all([
      prisma.invoice.findMany({
        where:
          fromDateObj || toDateObj
            ? {
                issuedAt: {
                  ...(fromDateObj ? { gte: fromDateObj } : {}),
                  ...(toDateObj ? { lte: toDateObj } : {}),
                },
              }
            : undefined,
        include: {
          booking: { select: { bookingCode: true, status: true, paymentStatus: true } },
          subscription: { select: { subscriptionCode: true, status: true } },
        },
        orderBy: { issuedAt: "desc" },
        take: 300,
      }),
      prisma.paymentLog.findMany({
        where:
          fromDateObj || toDateObj
            ? {
                createdAt: {
                  ...(fromDateObj ? { gte: fromDateObj } : {}),
                  ...(toDateObj ? { lte: toDateObj } : {}),
                },
              }
            : undefined,
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    ]);

    const totals = invoices.reduce(
      (acc, inv) => {
        acc.totalPaise += inv.totalPaise;
        return acc;
      },
      { totalPaise: 0 }
    );

    return NextResponse.json({ invoices, paymentLogs, totals });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to load reports" },
      { status: 500 }
    );
  }
}
