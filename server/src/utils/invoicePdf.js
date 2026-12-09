/**
 * Minimal, dependency-free PDF 1.4 generator for Karyoflow subscription invoices.
 * Uses built-in Type1 Helvetica & Helvetica-Bold fonts so every PDF viewer renders cleanly.
 */

function sanitizePdfText(value, fallback = 'N/A') {
  const raw = value === undefined || value === null || value === '' ? fallback : String(value);
  const normalized = raw
    .replace(/₹/g, 'INR ')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized || fallback;
}

function pdfEscape(text) {
  return sanitizePdfText(text, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text, maxChars = 44) {
  const clean = sanitizePdfText(text, '');
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function formatInr(amount) {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `INR ${formatted}`;
}

function formatDateLabel(dateValue) {
  const d = dateValue ? new Date(dateValue) : new Date();
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function buildInvoiceNumber(entry, paidAt) {
  const d = paidAt ? new Date(paidAt) : new Date();
  const ym = Number.isNaN(d.getTime())
    ? '202601'
    : `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const rawRef = String(entry?.paymentId || entry?.orderId || '000000')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-8)
    .toUpperCase();
  return `INV-${ym}-${rawRef || '000001'}`;
}

/**
 * Generates a PDF Buffer for a single payment history entry on a Subscription.
 */
function buildPaymentInvoicePdf({ user = {}, subscription = {}, entry = {} }) {
  const paidDate = entry.paidAt || subscription.currentPeriodStart || new Date();
  const invoiceNumber = buildInvoiceNumber(entry, paidDate);
  const isAdminGrant = entry.gateway === 'Admin Panel';
  const statusLabel = isAdminGrant ? 'ADMIN GRANT' : 'PAID';
  const gatewayLabel = sanitizePdfText(entry.gateway || 'Razorpay');
  const methodLabel = sanitizePdfText(entry.paymentMethod || entry.method || (isAdminGrant ? 'Admin Override' : 'UPI'));
  const paymentIdLabel = sanitizePdfText(entry.paymentId || '—', '-');
  const orderIdLabel = sanitizePdfText(entry.orderId || '—', '-');
  const amountNum = Number(entry.amount || 0);
  const amountText = formatInr(amountNum);

  const customerName = sanitizePdfText(user.name || 'Karyoflow Customer');
  const customerEmail = sanitizePdfText(user.email || 'Not provided');
  const planLines = wrapText(entry.plan || 'Karyoflow Subscription Plan', 40);
  const billingCycleText = isAdminGrant
    ? 'Admin Grant'
    : sanitizePdfText(subscription.billingCycle ? `${subscription.billingCycle[0].toUpperCase()}${subscription.billingCycle.slice(1)}` : 'Monthly');

  const commands = [];

  const drawText = ({ x, y, text, font = 'F1', size = 10, color = '0.09 0.11 0.16' }) => {
    commands.push(`BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm (${pdfEscape(text)}) Tj ET`);
  };

  const drawRect = ({ x, y, w, h, fillColor, strokeColor }) => {
    if (fillColor && strokeColor) {
      commands.push(`${fillColor} rg ${strokeColor} RG 0.8 w ${x} ${y} ${w} ${h} re B`);
    } else if (fillColor) {
      commands.push(`${fillColor} rg ${x} ${y} ${w} ${h} re f`);
    } else if (strokeColor) {
      commands.push(`${strokeColor} RG 0.8 w ${x} ${y} ${w} ${h} re S`);
    }
  };

  const drawLine = ({ x1, y1, x2, y2, color = '0.88 0.90 0.94', width = 0.8 }) => {
    commands.push(`${color} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  // 1. Header Banner
  drawRect({ x: 0, y: 752, w: 595, h: 90, fillColor: '0.086 0.106 0.149' });
  drawRect({ x: 0, y: 748, w: 595, h: 4, fillColor: '0.145 0.278 0.816' });

  drawText({ x: 48, y: 798, text: 'Karyoflow', font: 'F2', size: 22, color: '1 1 1' });
  drawText({ x: 48, y: 778, text: 'Team Task & Workspace Platform', font: 'F1', size: 9.5, color: '0.78 0.82 0.89' });

  drawText({ x: 410, y: 798, text: 'PAYMENT INVOICE', font: 'F2', size: 14, color: '1 1 1' });
  drawText({ x: 410, y: 778, text: invoiceNumber, font: 'F1', size: 9.5, color: '0.78 0.82 0.89' });

  // 2. Billed To & Invoice Details
  drawText({ x: 48, y: 716, text: 'BILLED TO', font: 'F2', size: 8.5, color: '0.42 0.46 0.54' });
  drawText({ x: 48, y: 698, text: customerName, font: 'F2', size: 12, color: '0.09 0.11 0.16' });
  drawText({ x: 48, y: 682, text: customerEmail, font: 'F1', size: 10, color: '0.32 0.36 0.44' });

  drawText({ x: 350, y: 716, text: 'INVOICE DETAILS', font: 'F2', size: 8.5, color: '0.42 0.46 0.54' });
  drawText({ x: 350, y: 698, text: 'Invoice No:', font: 'F1', size: 9.5, color: '0.42 0.46 0.54' });
  drawText({ x: 430, y: 698, text: invoiceNumber, font: 'F2', size: 9.5, color: '0.09 0.11 0.16' });

  drawText({ x: 350, y: 682, text: 'Payment Date:', font: 'F1', size: 9.5, color: '0.42 0.46 0.54' });
  drawText({ x: 430, y: 682, text: formatDateLabel(paidDate), font: 'F2', size: 9.5, color: '0.09 0.11 0.16' });

  drawText({ x: 350, y: 666, text: 'Status:', font: 'F1', size: 9.5, color: '0.42 0.46 0.54' });
  drawText({
    x: 430,
    y: 666,
    text: statusLabel,
    font: 'F2',
    size: 9.5,
    color: isAdminGrant ? '0.145 0.278 0.816' : '0.08 0.52 0.29',
  });

  drawLine({ x1: 48, y1: 644, x2: 547, y2: 644 });

  // 3. Transaction Summary Box
  drawRect({ x: 48, y: 544, w: 499, h: 82, fillColor: '0.973 0.980 0.992', strokeColor: '0.88 0.90 0.94' });
  drawText({ x: 64, y: 606, text: 'TRANSACTION & GATEWAY DETAILS', font: 'F2', size: 8.5, color: '0.42 0.46 0.54' });

  drawText({ x: 64, y: 586, text: 'Transaction ID:', font: 'F1', size: 9.5, color: '0.42 0.46 0.54' });
  drawText({ x: 146, y: 586, text: paymentIdLabel, font: 'F2', size: 9.5, color: '0.09 0.11 0.16' });

  drawText({ x: 64, y: 566, text: 'Order ID:', font: 'F1', size: 9.5, color: '0.42 0.46 0.54' });
  drawText({ x: 146, y: 566, text: orderIdLabel, font: 'F1', size: 9.5, color: '0.09 0.11 0.16' });

  drawText({ x: 332, y: 586, text: 'Gateway:', font: 'F1', size: 9.5, color: '0.42 0.46 0.54' });
  drawText({ x: 400, y: 586, text: gatewayLabel, font: 'F2', size: 9.5, color: '0.09 0.11 0.16' });

  drawText({ x: 332, y: 566, text: 'Method:', font: 'F1', size: 9.5, color: '0.42 0.46 0.54' });
  drawText({ x: 400, y: 566, text: methodLabel, font: 'F2', size: 9.5, color: '0.09 0.11 0.16' });

  // 4. Line Items Table
  const tableTop = 514;
  drawRect({ x: 48, y: tableTop - 26, w: 499, h: 26, fillColor: '0.945 0.961 0.980', strokeColor: '0.88 0.90 0.94' });
  drawText({ x: 62, y: tableTop - 16, text: 'DESCRIPTION', font: 'F2', size: 8.5, color: '0.32 0.36 0.44' });
  drawText({ x: 320, y: tableTop - 16, text: 'CYCLE', font: 'F2', size: 8.5, color: '0.32 0.36 0.44' });
  drawText({ x: 410, y: tableTop - 16, text: 'QTY', font: 'F2', size: 8.5, color: '0.32 0.36 0.44' });
  drawText({ x: 465, y: tableTop - 16, text: 'AMOUNT', font: 'F2', size: 8.5, color: '0.32 0.36 0.44' });

  const rowHeight = Math.max(48, 28 + planLines.length * 14);
  const rowBottom = tableTop - 26 - rowHeight;
  drawRect({ x: 48, y: rowBottom, w: 499, h: rowHeight, strokeColor: '0.88 0.90 0.94' });

  planLines.forEach((line, i) => {
    drawText({
      x: 62,
      y: tableTop - 44 - i * 14,
      text: line,
      font: i === 0 ? 'F2' : 'F1',
      size: 10,
      color: '0.09 0.11 0.16',
    });
  });

  drawText({ x: 320, y: tableTop - 44, text: billingCycleText, font: 'F1', size: 10, color: '0.32 0.36 0.44' });
  drawText({ x: 414, y: tableTop - 44, text: '1', font: 'F1', size: 10, color: '0.09 0.11 0.16' });
  drawText({ x: 465, y: tableTop - 44, text: amountText, font: 'F2', size: 10, color: '0.09 0.11 0.16' });

  // 5. Totals Summary
  const totalsY = rowBottom - 26;
  drawText({ x: 365, y: totalsY, text: 'Subtotal:', font: 'F1', size: 10, color: '0.42 0.46 0.54' });
  drawText({ x: 465, y: totalsY, text: amountText, font: 'F1', size: 10, color: '0.09 0.11 0.16' });

  drawText({ x: 365, y: totalsY - 18, text: 'Tax / GST:', font: 'F1', size: 10, color: '0.42 0.46 0.54' });
  drawText({ x: 465, y: totalsY - 18, text: 'INR 0.00', font: 'F1', size: 10, color: '0.09 0.11 0.16' });

  drawLine({ x1: 355, y1: totalsY - 30, x2: 547, y2: totalsY - 30, color: '0.78 0.82 0.89', width: 1 });
  drawRect({ x: 355, y: totalsY - 62, w: 192, h: 28, fillColor: '0.945 0.961 0.980' });
  drawText({ x: 365, y: totalsY - 51, text: 'Total Paid:', font: 'F2', size: 11, color: '0.09 0.11 0.16' });
  drawText({ x: 465, y: totalsY - 51, text: amountText, font: 'F2', size: 11, color: '0.145 0.278 0.816' });

  // 6. Footer
  drawLine({ x1: 48, y1: 96, x2: 547, y2: 96 });
  drawText({
    x: 48,
    y: 78,
    text: 'This is a computer-generated payment invoice from Karyoflow and does not require a physical signature.',
    font: 'F1',
    size: 8.5,
    color: '0.42 0.46 0.54',
  });
  drawText({
    x: 48,
    y: 62,
    text: 'Issued by Karyoflow  |  https://karyoflow.com  |  Retain this receipt for your billing records.',
    font: 'F1',
    size: 8.5,
    color: '0.42 0.46 0.54',
  });

  const streamContent = commands.join('\n') + '\n';
  const streamLength = Buffer.byteLength(streamContent, 'utf8');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  let body = header;
  const offsets = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, 'utf8');
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const pdfBuffer = Buffer.from(body + xref + trailer, 'utf8');

  return { pdfBuffer, invoiceNumber };
}

module.exports = {
  buildPaymentInvoicePdf,
  buildInvoiceNumber,
  sanitizePdfText,
};
