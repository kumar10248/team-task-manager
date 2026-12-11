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

/** Approximate glyph width in Helvetica / Helvetica-Bold for crisp alignment and wrapping. */
function measureTextWidth(text, font = 'F1', size = 10) {
  const str = sanitizePdfText(text, '');
  const narrow = new Set(['i', 'l', 'I', '!', '.', ',', ':', ';', "'", '|', ' ']);
  const thin = new Set(['f', 'j', 'r', 't', '-', '(', ')', '/']);
  const wide = new Set(['m', 'w', 'M', 'W', 'G', 'O', 'Q', '@', '%']);
  const boldBoost = font === 'F2' ? 1.03 : 1;

  let units = 0;
  for (const ch of str) {
    if (narrow.has(ch)) units += 0.278;
    else if (thin.has(ch)) units += 0.34;
    else if (wide.has(ch)) units += 0.78;
    else if (ch >= 'A' && ch <= 'Z') units += 0.63;
    else if (ch >= '0' && ch <= '9') units += 0.545;
    else units += 0.51;
  }
  return units * size * boldBoost;
}

/** Wraps arbitrary text (including long underscore/hyphen IDs) cleanly inside maxWidthPt without hiding characters. */
function wrapLineToWidth(text, maxWidthPt, font = 'F1', size = 9.5, maxLines = 3) {
  const clean = sanitizePdfText(text, '');
  if (!clean) return [''];
  if (measureTextWidth(clean, font, size) <= maxWidthPt) return [clean];

  const lines = [];
  let current = '';

  for (const word of clean.split(' ')) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureTextWidth(candidate, font, size) <= maxWidthPt) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = '';
    }

    if (measureTextWidth(word, font, size) <= maxWidthPt) {
      current = word;
    } else {
      let chunk = '';
      for (const ch of word) {
        if (measureTextWidth(chunk + ch, font, size) <= maxWidthPt) {
          chunk += ch;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }
  }

  if (current) lines.push(current);
  return lines.slice(0, maxLines);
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
  const gatewayRaw = sanitizePdfText(entry.gateway || 'Razorpay');
  const methodRaw = sanitizePdfText(entry.paymentMethod || entry.method || (isAdminGrant ? 'Admin Override' : 'UPI'));
  const paymentIdRaw = sanitizePdfText(entry.paymentId || '-', '-');
  const orderIdRaw = sanitizePdfText(entry.orderId || '-', '-');
  const amountNum = Number(entry.amount || 0);
  const amountText = formatInr(amountNum);

  const customerNameLines = wrapLineToWidth(user.name || 'Karyoflow Customer', 216, 'F2', 11, 2);
  const customerEmailLines = wrapLineToWidth(user.email || 'Not provided', 216, 'F1', 9.2, 2);
  const planLines = wrapLineToWidth(entry.plan || 'Karyoflow Subscription Plan', 222, 'F2', 10, 3);
  const billingCycleText = isAdminGrant
    ? 'Admin Grant'
    : sanitizePdfText(
        subscription.billingCycle
          ? `${subscription.billingCycle[0].toUpperCase()}${subscription.billingCycle.slice(1)}`
          : 'Monthly',
      );

  const periodStart = subscription.currentPeriodStart ? formatDateLabel(subscription.currentPeriodStart) : null;
  const periodEnd = subscription.currentPeriodEnd ? formatDateLabel(subscription.currentPeriodEnd) : null;
  const periodLabel = periodStart && periodEnd ? `${periodStart} - ${periodEnd}` : null;

  const commands = [];

  const drawText = ({ x, y, text, font = 'F1', size = 10, color = '0.078 0.118 0.200' }) => {
    commands.push(`BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEscape(text)}) Tj ET`);
  };

  const drawTextRight = ({ rightX, y, text, font = 'F1', size = 10, color = '0.078 0.118 0.200' }) => {
    const w = measureTextWidth(text, font, size);
    drawText({ x: rightX - w, y, text, font, size, color });
  };

  const drawRect = ({ x, y, w, h, fillColor, strokeColor, lineWidth = 0.75 }) => {
    if (fillColor && strokeColor) {
      commands.push(`${fillColor} rg ${strokeColor} RG ${lineWidth} w ${x} ${y} ${w} ${h} re B`);
    } else if (fillColor) {
      commands.push(`${fillColor} rg ${x} ${y} ${w} ${h} re f`);
    } else if (strokeColor) {
      commands.push(`${strokeColor} RG ${lineWidth} w ${x} ${y} ${w} ${h} re S`);
    }
  };

  const drawRoundedRect = ({ x, y, w, h, r = 6, fillColor, strokeColor, lineWidth = 0.75 }) => {
    const radius = Math.min(r, w / 2, h / 2);
    const k = 0.5522847498 * radius;
    const x2 = x + w;
    const y2 = y + h;

    const path = [
      `${(x + radius).toFixed(2)} ${y.toFixed(2)} m`,
      `${(x2 - radius).toFixed(2)} ${y.toFixed(2)} l`,
      `${(x2 - radius + k).toFixed(2)} ${y.toFixed(2)} ${x2.toFixed(2)} ${(y + radius - k).toFixed(2)} ${x2.toFixed(2)} ${(y + radius).toFixed(2)} c`,
      `${x2.toFixed(2)} ${(y2 - radius).toFixed(2)} l`,
      `${x2.toFixed(2)} ${(y2 - radius + k).toFixed(2)} ${(x2 - radius + k).toFixed(2)} ${y2.toFixed(2)} ${(x2 - radius).toFixed(2)} ${y2.toFixed(2)} c`,
      `${(x + radius).toFixed(2)} ${y2.toFixed(2)} l`,
      `${(x + radius - k).toFixed(2)} ${y2.toFixed(2)} ${x.toFixed(2)} ${(y2 - radius + k).toFixed(2)} ${x.toFixed(2)} ${(y2 - radius).toFixed(2)} c`,
      `${x.toFixed(2)} ${(y + radius).toFixed(2)} l`,
      `${x.toFixed(2)} ${(y + radius - k).toFixed(2)} ${(x + radius - k).toFixed(2)} ${y.toFixed(2)} ${(x + radius).toFixed(2)} ${y.toFixed(2)} c`,
      'h',
    ].join(' ');

    if (fillColor && strokeColor) {
      commands.push(`${fillColor} rg ${strokeColor} RG ${lineWidth} w ${path} B`);
    } else if (fillColor) {
      commands.push(`${fillColor} rg ${path} f`);
    } else if (strokeColor) {
      commands.push(`${strokeColor} RG ${lineWidth} w ${path} S`);
    }
  };

  const drawLine = ({ x1, y1, x2, y2, color = '0.886 0.910 0.941', width = 0.75 }) => {
    commands.push(`${color} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  // Palette
  const C_NAVY = '0.059 0.090 0.165';
  const C_SLATE = '0.278 0.333 0.412';
  const C_MUTED = '0.439 0.494 0.576';
  const C_BORDER = '0.886 0.910 0.941';
  const C_SURFACE = '0.976 0.984 0.996';
  const C_BLUE = '0.145 0.388 0.922';

  // 1. Top Brand Accent Bar + Clean Executive Header
  drawRect({ x: 0, y: 836, w: 595, h: 6, fillColor: C_BLUE });

  // Vector Karyoflow mark (matches LogoMark rounded primary square + white "K")
  drawRoundedRect({ x: 44, y: 780, w: 34, h: 34, r: 7.5, fillColor: C_BLUE });
  commands.push('1 1 1 RG 3.4 w 1 J 1 j 56.22 806.97 m 56.22 791.03 l S');
  commands.push('1 1 1 RG 3.4 w 1 J 1 j 65.78 806.97 m 58.08 799.00 l 66.31 791.03 l S');

  drawText({ x: 88, y: 800, text: 'Karyoflow', font: 'F2', size: 19, color: C_NAVY });
  drawText({ x: 88, y: 784, text: 'Co-operative CRM & Project Workspace', font: 'F1', size: 9, color: C_MUTED });

  drawTextRight({ rightX: 551, y: 802, text: 'PAYMENT INVOICE', font: 'F2', size: 15, color: C_NAVY });
  drawTextRight({ rightX: 551, y: 786, text: invoiceNumber, font: 'F1', size: 9.5, color: C_MUTED });

  // Status Pill Badge
  const pillW = isAdminGrant ? 88 : 52;
  const pillX = 551 - pillW;
  drawRoundedRect({
    x: pillX,
    y: 758,
    w: pillW,
    h: 19,
    r: 9.5,
    fillColor: isAdminGrant ? '0.937 0.957 1' : '0.914 0.980 0.941',
    strokeColor: isAdminGrant ? '0.749 0.859 0.996' : '0.655 0.906 0.761',
  });
  const badgeTextW = measureTextWidth(statusLabel, 'F2', 8);
  drawText({
    x: pillX + (pillW - badgeTextW) / 2,
    y: 764.5,
    text: statusLabel,
    font: 'F2',
    size: 8,
    color: isAdminGrant ? '0.114 0.306 0.847' : '0.059 0.463 0.251',
  });

  drawLine({ x1: 44, y1: 742, x2: 551, y2: 742, color: C_BORDER, width: 0.9 });

  // 2. Two-Column Cards: Billed To & Invoice Summary
  const billedCardH = Math.max(96, 62 + customerNameLines.length * 14 + customerEmailLines.length * 12);
  const billedCardBottom = 726 - billedCardH;

  drawRoundedRect({ x: 44, y: billedCardBottom, w: 246, h: billedCardH, r: 8, fillColor: C_SURFACE, strokeColor: C_BORDER });
  drawText({ x: 58, y: 709, text: 'BILLED TO', font: 'F2', size: 8, color: C_MUTED });
  customerNameLines.forEach((line, idx) => {
    drawText({ x: 58, y: 690 - idx * 14, text: line, font: 'F2', size: 11, color: C_NAVY });
  });
  const emailStartY = 690 - customerNameLines.length * 14 - 2;
  customerEmailLines.forEach((line, idx) => {
    drawText({ x: 58, y: emailStartY - idx * 12, text: line, font: 'F1', size: 9.2, color: C_SLATE });
  });
  drawText({
    x: 58,
    y: billedCardBottom + 14,
    text: 'Support: karyoflowofficial@gmail.com',
    font: 'F1',
    size: 8.2,
    color: C_MUTED,
  });

  drawRoundedRect({ x: 305, y: billedCardBottom, w: 246, h: billedCardH, r: 8, fillColor: C_SURFACE, strokeColor: C_BORDER });
  drawText({ x: 319, y: 709, text: 'INVOICE SUMMARY', font: 'F2', size: 8, color: C_MUTED });

  drawText({ x: 319, y: 690, text: 'Invoice No', font: 'F1', size: 9, color: C_MUTED });
  drawTextRight({ rightX: 537, y: 690, text: invoiceNumber, font: 'F2', size: 9, color: C_NAVY });

  drawText({ x: 319, y: 673, text: 'Payment Date', font: 'F1', size: 9, color: C_MUTED });
  drawTextRight({ rightX: 537, y: 673, text: formatDateLabel(paidDate), font: 'F2', size: 9, color: C_NAVY });

  drawText({ x: 319, y: 656, text: 'Billing Cycle', font: 'F1', size: 9, color: C_MUTED });
  drawTextRight({ rightX: 537, y: 656, text: billingCycleText, font: 'F2', size: 9, color: C_NAVY });

  drawText({ x: 319, y: 640, text: 'Currency', font: 'F1', size: 9, color: C_MUTED });
  drawTextRight({ rightX: 537, y: 640, text: 'INR (Indian Rupee)', font: 'F1', size: 9, color: C_SLATE });

  // 3. Transaction & Gateway Details (Spacious 2x2 Grid — full IDs & methods without truncation)
  const gatewayLines = wrapLineToWidth(gatewayRaw, 224, 'F2', 9.2, 2);
  const methodLines = wrapLineToWidth(methodRaw, 224, 'F2', 9.2, 2);
  const paymentIdLines = wrapLineToWidth(paymentIdRaw, 224, 'F2', 9, 2);
  const orderIdLines = wrapLineToWidth(orderIdRaw, 224, 'F1', 9, 2);

  const row1Count = Math.max(gatewayLines.length, methodLines.length);
  const row2Count = Math.max(paymentIdLines.length, orderIdLines.length);
  const txRow1H = 26 + row1Count * 12;
  const txRow2H = 26 + row2Count * 12;
  const txCardTop = billedCardBottom - 16;
  const txCardH = txRow1H + txRow2H;
  const txCardBottom = txCardTop - txCardH;
  const txMidY = txCardTop - txRow1H;

  drawRoundedRect({ x: 44, y: txCardBottom, w: 507, h: txCardH, r: 8, fillColor: '1 1 1', strokeColor: C_BORDER });
  drawLine({ x1: 58, y1: txMidY, x2: 537, y2: txMidY, color: C_BORDER, width: 0.65 });
  drawLine({ x1: 297, y1: txCardBottom + 10, x2: 297, y2: txCardTop - 10, color: C_BORDER, width: 0.65 });

  // Top-left: GATEWAY
  drawText({ x: 58, y: txCardTop - 16, text: 'GATEWAY', font: 'F2', size: 7.5, color: C_MUTED });
  gatewayLines.forEach((line, idx) => {
    drawText({ x: 58, y: txCardTop - 30 - idx * 12, text: line, font: 'F2', size: 9.2, color: C_NAVY });
  });

  // Top-right: METHOD
  drawText({ x: 311, y: txCardTop - 16, text: 'METHOD', font: 'F2', size: 7.5, color: C_MUTED });
  methodLines.forEach((line, idx) => {
    drawText({ x: 311, y: txCardTop - 30 - idx * 12, text: line, font: 'F2', size: 9.2, color: C_NAVY });
  });

  // Bottom-left: TRANSACTION ID
  drawText({ x: 58, y: txMidY - 16, text: 'TRANSACTION ID', font: 'F2', size: 7.5, color: C_MUTED });
  paymentIdLines.forEach((line, idx) => {
    drawText({ x: 58, y: txMidY - 30 - idx * 12, text: line, font: 'F2', size: 9, color: C_NAVY });
  });

  // Bottom-right: ORDER / REF ID
  drawText({ x: 311, y: txMidY - 16, text: 'ORDER / REF ID', font: 'F2', size: 7.5, color: C_MUTED });
  orderIdLines.forEach((line, idx) => {
    drawText({ x: 311, y: txMidY - 30 - idx * 12, text: line, font: 'F1', size: 9, color: C_SLATE });
  });

  // 4. Line Items Table (outer rounded border card with flush navy header)
  const tableTop = txCardBottom - 18;
  const headerH = 28;
  const extraLines = 1;
  const rowHeight = Math.max(48, 22 + (planLines.length + extraLines) * 14);
  const rowBottom = tableTop - headerH - rowHeight;

  drawRoundedRect({ x: 44, y: rowBottom, w: 507, h: headerH + rowHeight, r: 6, fillColor: '1 1 1', strokeColor: C_BORDER });
  drawRoundedRect({ x: 44, y: tableTop - headerH, w: 507, h: headerH, r: 6, fillColor: C_NAVY });
  drawRect({ x: 44, y: tableTop - headerH, w: 507, h: 8, fillColor: C_NAVY });

  drawText({ x: 58, y: tableTop - 17, text: 'DESCRIPTION', font: 'F2', size: 8, color: '1 1 1' });
  drawText({ x: 294, y: tableTop - 17, text: 'CYCLE', font: 'F2', size: 8, color: '1 1 1' });
  drawTextRight({ rightX: 386, y: tableTop - 17, text: 'QTY', font: 'F2', size: 8, color: '1 1 1' });
  drawTextRight({ rightX: 466, y: tableTop - 17, text: 'UNIT PRICE', font: 'F2', size: 8, color: '1 1 1' });
  drawTextRight({ rightX: 537, y: tableTop - 17, text: 'AMOUNT', font: 'F2', size: 8, color: '1 1 1' });

  planLines.forEach((line, i) => {
    drawText({
      x: 58,
      y: tableTop - 48 - i * 14,
      text: line,
      font: i === 0 ? 'F2' : 'F1',
      size: i === 0 ? 10 : 9.2,
      color: i === 0 ? C_NAVY : C_SLATE,
    });
  });

  const subLineY = tableTop - 48 - planLines.length * 14;
  drawText({
    x: 58,
    y: subLineY,
    text: periodLabel
      ? `Service Period: ${periodLabel}`
      : isAdminGrant
      ? 'Super Admin Workspace Access Grant'
      : 'Karyoflow Team Workspace Subscription',
    font: 'F1',
    size: 8.5,
    color: C_MUTED,
  });

  drawText({ x: 294, y: tableTop - 48, text: billingCycleText, font: 'F1', size: 9.5, color: C_SLATE });
  drawTextRight({ rightX: 386, y: tableTop - 48, text: '1', font: 'F1', size: 9.5, color: C_NAVY });
  drawTextRight({ rightX: 466, y: tableTop - 48, text: amountText, font: 'F1', size: 9.5, color: C_SLATE });
  drawTextRight({ rightX: 537, y: tableTop - 48, text: amountText, font: 'F2', size: 10, color: C_NAVY });

  // 5. Left Payment Verification Box & Right Totals Summary
  const summaryTop = rowBottom - 20;
  drawRoundedRect({
    x: 44,
    y: summaryTop - 94,
    w: 246,
    h: 94,
    r: 8,
    fillColor: C_SURFACE,
    strokeColor: C_BORDER,
  });
  drawText({ x: 58, y: summaryTop - 18, text: 'PAYMENT VERIFICATION', font: 'F2', size: 8, color: C_MUTED });
  const noteLines = wrapLineToWidth(
    isAdminGrant
      ? 'Workspace subscription access provisioned directly by Super Admin.'
      : `Settled cleanly via ${gatewayRaw} (${methodRaw}). All taxes inclusive where applicable.`,
    218,
    'F1',
    8.5,
    3,
  );
  noteLines.forEach((line, i) => {
    drawText({ x: 58, y: summaryTop - 36 - i * 13, text: line, font: 'F1', size: 8.5, color: C_SLATE });
  });
  drawText({
    x: 58,
    y: summaryTop - 78,
    text: 'Retain this receipt for your billing records.',
    font: 'F1',
    size: 8,
    color: C_MUTED,
  });

  // Right Totals Breakdown
  drawText({ x: 318, y: summaryTop - 16, text: 'Subtotal', font: 'F1', size: 9.5, color: C_MUTED });
  drawTextRight({ rightX: 541, y: summaryTop - 16, text: amountText, font: 'F1', size: 9.5, color: C_NAVY });

  drawText({ x: 318, y: summaryTop - 34, text: 'Tax / GST (0%)', font: 'F1', size: 9.5, color: C_MUTED });
  drawTextRight({ rightX: 541, y: summaryTop - 34, text: 'INR 0.00', font: 'F1', size: 9.5, color: C_NAVY });

  drawText({ x: 318, y: summaryTop - 52, text: 'Discount', font: 'F1', size: 9.5, color: C_MUTED });
  drawTextRight({ rightX: 541, y: summaryTop - 52, text: 'INR 0.00', font: 'F1', size: 9.5, color: C_NAVY });

  drawRoundedRect({
    x: 308,
    y: summaryTop - 94,
    w: 243,
    h: 32,
    r: 8,
    fillColor: '0.937 0.957 1',
    strokeColor: '0.749 0.859 0.996',
  });
  drawText({ x: 320, y: summaryTop - 82, text: 'Total Paid', font: 'F2', size: 10.5, color: C_NAVY });
  drawTextRight({ rightX: 539, y: summaryTop - 82, text: amountText, font: 'F2', size: 11.5, color: C_BLUE });

  // 6. Executive Footer
  drawLine({ x1: 44, y1: 86, x2: 551, y2: 86, color: C_BORDER, width: 0.75 });
  drawText({
    x: 44,
    y: 68,
    text: 'Karyoflow  |  https://karyoflow.com  |  karyoflowofficial@gmail.com',
    font: 'F2',
    size: 8.5,
    color: C_SLATE,
  });
  drawTextRight({
    rightX: 551,
    y: 68,
    text: 'Computer-generated payment invoice',
    font: 'F1',
    size: 8.5,
    color: C_MUTED,
  });
  drawText({
    x: 44,
    y: 54,
    text: 'This is a computer-generated payment invoice from Karyoflow and does not require a physical signature.',
    font: 'F1',
    size: 8,
    color: C_MUTED,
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
