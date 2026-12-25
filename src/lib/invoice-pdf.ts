import { jsPDF } from "jspdf";
import { BUSINESS_INFO } from "./constants";

export interface InvoiceLineItem {
  description: string;
  qty: number;
  amountPaise: number;
}

export interface InvoicePdfInput {
  invoiceNumber: string;
  issuedAt: Date;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  customerCompany?: string | null;
  lineItems: InvoiceLineItem[];
  totalPaise: number;
  referenceCode: string;
}

function formatRs(paise: number): string {
  return `Rs. ${(paise / 100).toFixed(2)}`;
}

export function generateInvoicePdfBuffer(data: InvoicePdfInput): Uint8Array {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const left = 48;
  const right = 547;
  let y = 52;

  // Header Banner
  doc.setFillColor(15, 30, 54); // #0F1E36
  doc.rect(0, 0, 595, 92, "F");

  doc.setTextColor(212, 168, 83); // #D4A853
  doc.setFont("times", "bold");
  doc.setFontSize(22);
  doc.text("CoWorkMysore", left, 42);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("PAYMENT RECEIPT", right, 38, { align: "right" });
  doc.setFontSize(9);
  doc.text(`Invoice #: ${data.invoiceNumber}`, right, 54, { align: "right" });
  doc.text(
    `Date: ${new Date(data.issuedAt).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })}`,
    right,
    68,
    { align: "right" }
  );

  y = 120;
  doc.setTextColor(15, 30, 54);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("SUPPLIER DETAILS", left, y);
  doc.text("BILLED TO", 320, y);

  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);

  doc.text(BUSINESS_INFO.legalName, left, y);
  doc.text(data.customerCompany || data.customerName, 320, y);

  y += 14;
  if (data.customerCompany) {
    doc.text(`Attn: ${data.customerName}`, 320, y);
  } else {
    doc.text(`Email: ${data.customerEmail}`, 320, y);
  }

  y += 14;
  doc.text(`Phone: ${BUSINESS_INFO.phoneDisplay}`, left, y);
  doc.text(`Phone: ${data.customerPhone || "-"}`, 320, y);

  y += 14;
  const addrLines = doc.splitTextToSize(BUSINESS_INFO.address, 240);
  doc.text(addrLines, left, y);
  doc.text(`Ref: ${data.referenceCode}`, 320, y);
  if (data.customerCompany) {
    doc.text(`Email: ${data.customerEmail}`, 320, y + 14);
  }

  y += 54;

  // Table Header
  doc.setFillColor(250, 248, 245);
  doc.rect(left, y, right - left, 24, "F");
  doc.setDrawColor(220, 210, 195);
  doc.line(left, y, right, y);
  doc.line(left, y + 24, right, y + 24);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 30, 54);
  doc.text("Description", left + 8, y + 16);
  doc.text("Qty", 405, y + 16);
  doc.text("Amount", right - 8, y + 16, { align: "right" });

  y += 24;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(51, 65, 85);

  for (const item of data.lineItems) {
    const descLines = doc.splitTextToSize(item.description, 270);
    const rowHeight = Math.max(24, descLines.length * 13 + 10);
    doc.text(descLines, left + 8, y + 15);
    doc.text(String(item.qty), 405, y + 15);
    doc.text(formatRs(item.amountPaise), right - 8, y + 15, { align: "right" });
    y += rowHeight;
    doc.setDrawColor(238, 234, 226);
    doc.line(left, y, right, y);
  }

  y += 32;
  const labelX = 360;
  doc.setFontSize(11);
  doc.setDrawColor(15, 30, 54);
  doc.line(labelX, y, right, y);

  y += 22;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(15, 30, 54);
  doc.text("Amount Paid:", labelX, y);
  doc.text(formatRs(data.totalPaise), right - 8, y, { align: "right" });

  // Footer
  y += 50;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "This is a computer-generated payment receipt.",
    left,
    y
  );
  doc.text(
    `${BUSINESS_INFO.brand} · ${BUSINESS_INFO.domain} · ${BUSINESS_INFO.phoneDisplay}`,
    left,
    y + 14
  );

  const arrayBuffer = doc.output("arraybuffer");
  return new Uint8Array(arrayBuffer);
}
