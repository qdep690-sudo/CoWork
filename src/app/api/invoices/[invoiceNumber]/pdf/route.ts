import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  generateInvoicePdfBuffer,
  type InvoiceLineItem,
} from "@/lib/invoice-pdf";

export async function GET(
  _req: Request,
  context: { params: Promise<{ invoiceNumber: string }> }
) {
  try {
    const { invoiceNumber } = await context.params;
    const invoice = await prisma.invoice.findUnique({
      where: { invoiceNumber },
      include: {
        booking: { select: { bookingCode: true } },
        subscription: { select: { subscriptionCode: true } },
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const lineItems = (invoice.lineItemsJson as unknown as InvoiceLineItem[]) || [];
    const referenceCode =
      invoice.booking?.bookingCode ||
      invoice.subscription?.subscriptionCode ||
      invoice.invoiceNumber;

    const pdfBytes = generateInvoicePdfBuffer({
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: invoice.issuedAt,
      customerName: invoice.customerName,
      customerEmail: invoice.customerEmail,
      customerPhone: invoice.customerPhone,
      customerCompany: invoice.customerCompany,
      lineItems,
      totalPaise: invoice.totalPaise,
      referenceCode,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.pdf"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    console.error("GET /api/invoices/[invoiceNumber]/pdf error:", err);
    return NextResponse.json(
      { error: "Failed to generate PDF invoice" },
      { status: 500 }
    );
  }
}
