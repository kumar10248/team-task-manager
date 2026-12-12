const nodemailer = require('nodemailer');
const { resolveDisplayTimeZone, formatMeetingWindowInZone } = require('./timezone');

/**
 * Strips whitespace and accidental wrapping quotes (common when pasting into hosting env UIs).
 */
function normalizeSender(raw) {
  let val = String(raw || '').trim();
  while (
    val.length >= 2 &&
    ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

/**
 * Extracts `{ name, email }` from `"Display Name <user@domain.com>"` or `"user@domain.com"`.
 */
function parseSenderIdentity(raw, fallbackName = 'Karyoflow Security') {
  const normalized = normalizeSender(raw);
  if (!normalized) return { name: fallbackName, email: '' };
  const match = normalized.match(/^(.*?)\s*<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>$/);
  if (match) {
    const parsedName = normalizeSender(match[1]) || fallbackName;
    return { name: parsedName, email: match[2].trim() };
  }
  return { name: fallbackName, email: normalized };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Creates and returns a configured Nodemailer transporter using environment variables.
 */
function createTransporter() {
  const host = (process.env.SMTP_HOST || '').trim();
  const rawUser = process.env.SMTP_USER || '';
  const rawPass = process.env.SMTP_PASS || '';
  const service = (process.env.SMTP_SERVICE || '').trim().toLowerCase();

  const user = rawUser.trim();
  // Strip all whitespace from pass (essential for Google 16-char App Passwords like "abcd efgh ijkl mnop")
  const pass = rawPass.replace(/\s+/g, '');

  if (!user || !pass) {
    return null;
  }

  const isGmail = service === 'gmail' || host.toLowerCase().includes('gmail') || user.toLowerCase().endsWith('@gmail.com');

  // Short 8-second timeout so requests do not hang when cloud firewalls (e.g. Render free tier) block ports
  const timeoutOptions = {
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 8000,
  };

  // 1. Gmail specialized transport (uses port 465 SSL, official and most reliable)
  if (isGmail) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass },
      ...timeoutOptions,
      tls: {
        rejectUnauthorized: false,
      },
    });
  }

  // 2. Custom SMTP host transporter
  if (host) {
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;

    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      ...timeoutOptions,
      tls: {
        rejectUnauthorized: false,
      },
    });
  }

  return null;
}

/**
 * Sends email using Resend REST API over HTTPS (Port 443).
 * Never blocked by Render or other cloud firewalls.
 */
async function sendViaResend({ to, subject, code, htmlContent, textContent, purposeText = 'verification' }) {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return null;

  const fromEmail = normalizeSender(process.env.RESEND_FROM || process.env.EMAIL_FROM);
  if (!fromEmail) {
    throw new Error('Resend sender email is not configured (set RESEND_FROM or EMAIL_FROM in .env).');
  }

  const replyTo = normalizeSender(process.env.EMAIL_REPLY_TO);
  const payload = {
    from: fromEmail,
    to: [to],
    subject,
    html: htmlContent,
    text: textContent,
  };
  if (replyTo) {
    payload.reply_to = replyTo;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errorMsg = data.message || `Resend API error (${response.status})`;

    // Only Resend's onboarding@resend.dev sandbox restriction allows forwarding to the account owner.
    // Custom domain verification failures ("The <domain> domain is not verified") must fail over or throw.
    const isOnboardingSandbox =
      errorMsg.includes('testing emails to your own email address') ||
      fromEmail.toLowerCase().includes('onboarding@resend.dev');

    if (isOnboardingSandbox) {
      if (!code) {
        console.warn(`[Email Service] Skipping non-OTP ${purposeText} email to ${to} in Resend sandbox mode.`);
        return { success: true, sandboxSkipped: true };
      }
      const match = errorMsg.match(/\(([^)]+@[^)]+)\)/);
      const ownerEmail = match ? match[1] : (process.env.SMTP_USER || null);

      console.warn('\n' + '='.repeat(64));
      console.warn('⚠️  RESEND TESTING SANDBOX RESTRICTION');
      console.warn(`Resend sandbox only allows delivering directly to your account email (${ownerEmail || 'owner'}).`);
      console.warn(`🔑 [VERIFICATION CODE FOR ${to}]: ${code}`);
      console.warn('='.repeat(64) + '\n');

      if (ownerEmail && ownerEmail.toLowerCase() !== to.toLowerCase()) {
        try {
          console.log(`[Email Service] Forwarding verification code to Resend account owner: ${ownerEmail}...`);
          const forwardRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromEmail,
              to: [ownerEmail],
              subject: `[Karyoflow Code for ${to}]: ${code}`,
              html: `
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #FFFFFF; color: #0F172A; border: 1px solid #E3E8EF; padding: 28px; border-radius: 12px; max-width: 500px;">
                  <h2 style="color: #2547D0; margin-top: 0;">Karyoflow Verification Code</h2>
                  <p style="color: #64748B; font-size: 14px; line-height: 1.5;">
                    A ${escapeHtml(purposeText)} was requested for: <strong style="color: #0F172A;">${escapeHtml(to)}</strong>.
                  </p>
                  <p style="color: #64748B; font-size: 13px; line-height: 1.5;">
                    Because your Resend account is in testing sandbox mode, Resend forwarded this email to your verified account address (<strong style="color: #0F172A;">${escapeHtml(ownerEmail)}</strong>):
                  </p>
                  <div style="background: #F6F8FB; border: 1px solid #E3E8EF; padding: 18px; border-radius: 8px; font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; color: #2547D0; margin: 20px 0;">
                    ${escapeHtml(code)}
                  </div>
                  <p style="font-size: 12px; color: #64748B; line-height: 1.4;">
                    To deliver directly to any recipient without forwarding, verify a domain at <a href="https://resend.com/domains" style="color: #2547D0;">resend.com/domains</a> or use Brevo.
                  </p>
                </div>
              `,
              text: `${purposeText} verification code for ${to}: ${code}\nForwarded to ${ownerEmail} because Resend is in testing sandbox mode.`,
            }),
          });

          if (forwardRes.ok) {
            console.log(`[Email Service] Verification code successfully forwarded to ${ownerEmail}`);
            return {
              success: true,
              sandboxForwarded: true,
              forwardedTo: ownerEmail,
              message: `Resend sandbox: Verification code was delivered to your account email (${ownerEmail}).`,
            };
          }
        } catch (forwardErr) {
          console.error('[Email Service] Failed forwarding to owner:', forwardErr.message);
        }
      }

      return {
        success: true,
        renderBlocked: true,
        message: `Resend sandbox: Code logged in deployment logs (${code}). Verify your domain at resend.com/domains to deliver directly.`,
      };
    }

    throw new Error(errorMsg);
  }

  console.log(`[Email Service] Delivered via Resend HTTPS API to ${to}. ID: ${data.id}`);
  return { success: true, messageId: data.id, provider: 'resend' };
}

/**
 * Sends email using Brevo (Sendinblue) REST API over HTTPS (Port 443).
 */
async function sendViaBrevo({ to, name, subject, htmlContent, textContent }) {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  if (!apiKey) return null;

  const sender = parseSenderIdentity(process.env.BREVO_SENDER || process.env.EMAIL_FROM);
  if (!sender.email) {
    throw new Error('Brevo sender email is not configured (set BREVO_SENDER or EMAIL_FROM in .env).');
  }

  const replyTo = parseSenderIdentity(process.env.EMAIL_REPLY_TO);
  const payload = {
    sender,
    to: [{ email: to, name: name || to }],
    subject,
    htmlContent,
    textContent,
  };
  if (replyTo.email) {
    payload.replyTo = { email: replyTo.email, name: replyTo.name };
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Brevo API error (${response.status})`);
  }

  console.log(`[Email Service] Delivered via Brevo HTTPS API to ${to}. ID: ${data.messageId}`);
  return { success: true, messageId: data.messageId, provider: 'brevo' };
}

/**
 * Sends email using Nodemailer SMTP.
 */
async function sendViaSMTP({ to, subject, htmlContent, textContent }) {
  const transporter = createTransporter();
  if (!transporter) return null;

  const rawUser = (process.env.SMTP_USER || '').trim();
  const host = (process.env.SMTP_HOST || '').trim();
  const service = (process.env.SMTP_SERVICE || '').trim().toLowerCase();
  const isGmail = service === 'gmail' || host.toLowerCase().includes('gmail') || rawUser.toLowerCase().endsWith('@gmail.com');

  const fromEnv = normalizeSender(process.env.EMAIL_FROM);
  let fromAddress;
  if (isGmail) {
    if (!rawUser) {
      throw new Error('SMTP sender email is not configured (set SMTP_USER in .env).');
    }
    fromAddress = `"Karyoflow Security" <${rawUser}>`;
  } else if (fromEnv) {
    fromAddress = fromEnv;
  } else if (rawUser) {
    fromAddress = `"Karyoflow Security" <${rawUser}>`;
  } else {
    throw new Error('SMTP sender email is not configured (set EMAIL_FROM or SMTP_USER in .env).');
  }

  const replyTo = normalizeSender(process.env.EMAIL_REPLY_TO);
  const mailOptions = {
    from: fromAddress,
    to,
    subject,
    text: textContent,
    html: htmlContent,
  };
  if (replyTo) {
    mailOptions.replyTo = replyTo;
  }

  const info = await transporter.sendMail(mailOptions);
  console.log(`[Email Service] Delivered via SMTP to ${to}. MessageId: ${info.messageId}`);
  return { success: true, messageId: info.messageId, provider: 'smtp' };
}

function buildOtpEmailContent({
  to,
  name,
  code,
  pageTitle,
  headerSubtitle,
  heading,
  introLine,
  safetyNotice,
  textTitle,
  textIntro,
  textIgnore,
}) {
  const safeName = escapeHtml(name || 'there');
  const safeTo = escapeHtml(to);
  const safeCode = escapeHtml(code);

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageTitle)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F6F8FB; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F6F8FB; padding: 40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 520px; background-color: #FFFFFF; border: 1px solid #E3E8EF; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 2px rgba(15,23,42,0.06);" cellspacing="0" cellpadding="0">
          
          <!-- Header Banner -->
          <tr>
            <td style="padding: 32px 32px 24px; text-align: center; background-color: #0F1E3D;">
              <div style="display: inline-block; width: 44px; height: 44px; background-color: #2547D0; border-radius: 10px; line-height: 44px; text-align: center; color: #ffffff; font-weight: 600; font-size: 22px; margin-bottom: 12px;">
                K
              </div>
              <h1 style="margin: 0; font-size: 22px; font-weight: 600; color: #ffffff; letter-spacing: -0.01em;">Karyoflow</h1>
              <p style="margin: 4px 0 0; font-size: 13px; color: #CBD5E1;">${escapeHtml(headerSubtitle)}</p>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 32px 32px 28px;">
              <h2 style="margin: 0 0 12px; font-size: 18px; font-weight: 600; color: #0F172A;">${escapeHtml(heading)}</h2>
              <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #64748B;">
                Hello ${safeName},<br><br>
                ${introLine(safeTo)}
              </p>

              <!-- Verification Code Display -->
              <div style="background: #F6F8FB; border: 1px solid #E3E8EF; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0;">
                <span style="display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #2547D0; font-weight: 600; margin-bottom: 8px;">6-Digit Verification OTP</span>
                <span style="font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 700; letter-spacing: 12px; color: #0F172A;">${safeCode}</span>
              </div>

              <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.5; color: #64748B;">
                ⏱ This OTP will expire in <strong style="color: #0F172A;">15 minutes</strong>.
              </p>

              <div style="padding: 14px 16px; background: #FEF3C7; border-left: 3px solid #D97706; border-radius: 6px; margin: 20px 0;">
                <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #92400E;">
                  ${safetyNotice}
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 32px; background-color: #F6F8FB; border-top: 1px solid #E3E8EF; text-align: center;">
              <p style="margin: 0; font-size: 11px; color: #64748B; line-height: 1.5;">
                This automated message was sent by Karyoflow.<br>
                Please do not reply directly to this email.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

  const textContent = `
${textTitle}

Hello ${name || 'there'},

${textIntro}

Verification Code: ${code}

This OTP will expire in 15 minutes.

${textIgnore}

— Karyoflow Security Team
`;

  return { htmlContent, textContent };
}

/**
 * Delivers a transactional OTP email using Resend (Port 443) -> Brevo (Port 443) -> Nodemailer SMTP.
 */
async function deliverOtpEmail({ to, name, subject, htmlContent, textContent, code, purposeText }) {
  const providerErrors = [];

  // 1. Try Resend HTTPS API (Recommended for Render, uses port 443)
  if ((process.env.RESEND_API_KEY || '').trim()) {
    try {
      const resendResult = await sendViaResend({ to, subject, code, htmlContent, textContent, purposeText });
      if (resendResult) return resendResult;
    } catch (resendErr) {
      console.error('[Email Service] Resend delivery failed:', resendErr.message);
      providerErrors.push(`Resend: ${resendErr.message}`);
    }
  }

  // 2. Try Brevo HTTPS API (uses port 443)
  if ((process.env.BREVO_API_KEY || '').trim()) {
    try {
      const brevoResult = await sendViaBrevo({ to, name, subject, htmlContent, textContent });
      if (brevoResult) return brevoResult;
    } catch (brevoErr) {
      console.error('[Email Service] Brevo delivery failed:', brevoErr.message);
      providerErrors.push(`Brevo: ${brevoErr.message}`);
    }
  }

  // 3. Try Nodemailer SMTP
  try {
    const smtpResult = await sendViaSMTP({ to, subject, htmlContent, textContent });
    if (smtpResult) return smtpResult;
  } catch (smtpErr) {
    const isTimeout = smtpErr.code === 'ETIMEDOUT' || smtpErr.timeoutType === 'CONNECT_TIMEOUT';

    if (isTimeout && providerErrors.length === 0) {
      if (!code) {
        console.warn(`[Email Service] Render blocks SMTP ports (ETIMEDOUT); skipped ${purposeText} email to ${to}.`);
        return { success: true, renderBlocked: true };
      }
      console.error('\n' + '='.repeat(64));
      console.error('⚠️  RENDER FIREWALL BLOCKED OUTBOUND SMTP (ETIMEDOUT)');
      console.error('Render blocks outbound SMTP ports 25, 465, and 587 on free tier.');
      console.error(`\n🔑 [RENDER DASHBOARD FALLBACK] Verification code for ${to}: ${code}\n`);
      console.error('💡 RECOMMENDED FIX:');
      console.error('   Add RESEND_API_KEY + RESEND_FROM="Karyoflow Security <no-reply@karyoflow.com>" in Render.');
      console.error('='.repeat(64) + '\n');

      return {
        success: true,
        renderBlocked: true,
        message: 'Render free tier blocks SMTP ports (ETIMEDOUT). Your code was logged in Render Dashboard logs! Configure RESEND_API_KEY and RESEND_FROM in Render to send real emails over HTTPS.',
      };
    }

    console.error('[Email Service] SMTP delivery failed:', smtpErr.message);
    providerErrors.push(`SMTP: ${smtpErr.message}`);
  }

  if (providerErrors.length > 0) {
    throw new Error(providerErrors.join(' | '));
  }

  // No email provider configured
  console.error('⚠️ [Email Service] No email provider configured in server/.env.');
  throw new Error('Email service is not configured on the server (set RESEND_API_KEY, BREVO_API_KEY, or SMTP credentials in .env).');
}

/**
 * Sends a password reset email containing the 6-digit verification code.
 */
async function sendPasswordResetEmail({ to, name, code }) {
  const { htmlContent, textContent } = buildOtpEmailContent({
    to,
    name,
    code,
    pageTitle: 'Reset Your Password - Karyoflow',
    headerSubtitle: 'Account Security Verification',
    heading: 'Password Reset Request',
    introLine: (safeTo) =>
      `We received a request to reset the password for your Karyoflow account (<strong style="color: #0F172A;">${safeTo}</strong>). Use the verification code below to complete the reset:`,
    safetyNotice:
      "<strong>Didn't request this?</strong> If you did not ask for a password reset, you can safely ignore this email. Your current password remains active and secure.",
    textTitle: 'Karyoflow - Password Reset Verification Code',
    textIntro: 'We received a request to reset your password. Use the verification code below:',
    textIgnore: 'If you did not request this, you can safely ignore this email.',
  });

  return deliverOtpEmail({
    to,
    name,
    subject: `${code} is your Karyoflow verification code`,
    htmlContent,
    textContent,
    code,
    purposeText: 'password reset',
  });
}

/**
 * Sends a signup email verification OTP containing the 6-digit verification code.
 */
async function sendSignupOtpEmail({ to, name, code }) {
  const { htmlContent, textContent } = buildOtpEmailContent({
    to,
    name,
    code,
    pageTitle: 'Verify Your Email - Karyoflow',
    headerSubtitle: 'Welcome to Karyoflow',
    heading: 'Confirm Your Email Address',
    introLine: (safeTo) =>
      `Thanks for signing up for Karyoflow! Enter the 6-digit OTP below to verify <strong style="color: #0F172A;">${safeTo}</strong> and activate your workspace account:`,
    safetyNotice:
      "<strong>Didn't create an account?</strong> If you did not sign up for Karyoflow, you can safely ignore this email.",
    textTitle: 'Karyoflow - Email Verification OTP',
    textIntro: 'Thanks for signing up for Karyoflow! Enter this 6-digit OTP to verify your email address:',
    textIgnore: 'If you did not create a Karyoflow account, you can safely ignore this email.',
  });

  return deliverOtpEmail({
    to,
    name,
    subject: `${code} is your Karyoflow signup OTP`,
    htmlContent,
    textContent,
    code,
    purposeText: 'signup verification',
  });
}

/**
 * Sends a 6-digit OTP to confirm deleting a user's account.
 */
async function sendAccountDeleteOtpEmail({ to, name, code }) {
  const { htmlContent, textContent } = buildOtpEmailContent({
    to,
    name,
    code,
    pageTitle: 'Confirm Account Deletion - Karyoflow',
    headerSubtitle: 'Account Security Verification',
    heading: 'Confirm Account Deletion',
    introLine: (safeTo) =>
      `We received a request to permanently delete the Karyoflow account for <strong style="color: #0F172A;">${safeTo}</strong>. Enter the 6-digit verification OTP below to confirm:`,
    safetyNotice:
      '<strong>Important:</strong> Proceeding with this OTP will delete your account and personal data. If you did not request this, ignore this email and change your password immediately.',
    textTitle: 'Karyoflow - Account Deletion Verification OTP',
    textIntro: 'We received a request to delete your Karyoflow account. Use the verification OTP below to confirm:',
    textIgnore: 'If you did not request account deletion, ignore this email and secure your password immediately.',
  });

  return deliverOtpEmail({
    to,
    name,
    subject: `${code} is your Karyoflow account deletion OTP`,
    htmlContent,
    textContent,
    code,
    purposeText: 'account deletion',
  });
}

function resolveWorkspaceUrl() {
  const candidates = [process.env.SITE_URL, process.env.CLIENT_URL];
  for (const raw of candidates) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const isLoopback = ['localhost', '127.0.0.1', '0.0.0.0'].includes(parsed.hostname);
      if (isLoopback && process.env.NODE_ENV === 'production') continue;
      return parsed.origin;
    } catch {
      continue;
    }
  }
  return 'https://karyoflow.com';
}

/**
 * Sends a polished welcome & confirmation email after signup OTP verification completes.
 */
async function sendWelcomeEmail({ to, name }) {
  const safeName = escapeHtml(name || 'there');
  const safeTo = escapeHtml(to);
  const workspaceUrl = resolveWorkspaceUrl();
  const dashboardUrl = `${workspaceUrl}/dashboard`;
  const safeDashboardUrl = escapeHtml(dashboardUrl);

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to Karyoflow</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F6F8FB; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F6F8FB; padding: 40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 560px; background-color: #FFFFFF; border: 1px solid #E3E8EF; border-radius: 16px; overflow: hidden; box-shadow: 0 8px 24px rgba(15, 30, 61, 0.06);" cellspacing="0" cellpadding="0">

          <!-- Hero Banner -->
          <tr>
            <td style="padding: 40px 36px 32px; text-align: center; background: linear-gradient(135deg, #0F1E3D 0%, #1B356B 100%);">
              <div style="display: inline-block; width: 52px; height: 52px; background-color: #2547D0; border-radius: 14px; line-height: 52px; text-align: center; color: #FFFFFF; font-weight: 700; font-size: 24px; margin-bottom: 16px; box-shadow: 0 6px 16px rgba(37, 71, 208, 0.35);">
                K
              </div>
              <div style="margin-bottom: 10px;">
                <span style="display: inline-block; padding: 4px 12px; border-radius: 999px; background-color: rgba(16, 185, 129, 0.18); border: 1px solid rgba(52, 211, 153, 0.35); color: #6EE7B7; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;">
                  ✓ Account Confirmed
                </span>
              </div>
              <h1 style="margin: 0; font-size: 26px; font-weight: 700; color: #FFFFFF; letter-spacing: -0.02em;">
                Welcome to Karyoflow
              </h1>
              <p style="margin: 8px 0 0; font-size: 14px; color: #CBD5E1; line-height: 1.5;">
                Your co-operative CRM &amp; project workspace is officially ready.
              </p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 36px 36px 28px;">
              <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 600; color: #0F172A;">
                Glad you&apos;re here, ${safeName}!
              </h2>
              <p style="margin: 0 0 24px; font-size: 14px; line-height: 1.65; color: #475569;">
                Your email address (<strong style="color: #0F172A;">${safeTo}</strong>) has been verified and your Karyoflow account is now active. Everything your team needs to plan, collaborate, and ship is waiting inside your dashboard.
              </p>

              <!-- Feature Highlights -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 28px;">
                <tr>
                  <td style="padding: 14px 16px; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="padding-bottom: 12px; border-bottom: 1px solid #E2E8F0;">
                          <div style="font-size: 13px; font-weight: 600; color: #0F172A;">📋 Projects, Boards &amp; Sprints</div>
                          <div style="font-size: 12px; color: #64748B; margin-top: 2px;">Organize tasks, dependencies, cycles, and team docs in one shared space.</div>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0;">
                          <div style="font-size: 13px; font-weight: 600; color: #0F172A;">🎥 Live Video Syncs &amp; Agendas</div>
                          <div style="font-size: 12px; color: #64748B; margin-top: 2px;">Launch instant meeting rooms and turn action items directly into tasks.</div>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding-top: 12px;">
                          <div style="font-size: 13px; font-weight: 600; color: #0F172A;">⏱ Attendance &amp; Team Insights</div>
                          <div style="font-size: 12px; color: #64748B; margin-top: 2px;">Track shifts, workload capacity, and daily team check-ins effortlessly.</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- CTA Button -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding: 4px 0 8px;">
                    <a href="${safeDashboardUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 13px 28px; background-color: #2547D0; color: #FFFFFF; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 10px; box-shadow: 0 4px 14px rgba(37, 71, 208, 0.3);">
                      Open Your Workspace →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 36px; background-color: #F6F8FB; border-top: 1px solid #E3E8EF; text-align: center;">
              <p style="margin: 0 0 6px; font-size: 12px; color: #64748B; line-height: 1.5;">
                Signed up with <strong>${safeTo}</strong> • Powered by <strong style="color: #0F1E3D;">Karyoflow</strong>
              </p>
              <p style="margin: 0; font-size: 11px; color: #94A3B8; line-height: 1.5;">
                This is an automated confirmation email. Please do not reply directly to this message.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

  const textContent = `
Welcome to Karyoflow!

Hello ${name || 'there'},

Your email (${to}) has been verified and your Karyoflow account is now active.

What you can do right away:
- Projects, Boards & Sprints: Organize tasks, dependencies, cycles, and team docs.
- Live Video Syncs & Agendas: Launch instant meeting rooms and convert action items into tasks.
- Attendance & Team Insights: Track shifts, workload capacity, and daily check-ins.

Open your workspace: ${dashboardUrl}

— The Karyoflow Team
`;

  return deliverOtpEmail({
    to,
    name,
    subject: 'Welcome to Karyoflow — Your account is ready!',
    htmlContent,
    textContent,
    code: null,
    purposeText: 'welcome confirmation',
  });
}

function hasEmailProviderConfigured() {
  const hasResend = Boolean((process.env.RESEND_API_KEY || '').trim() && normalizeSender(process.env.RESEND_FROM || process.env.EMAIL_FROM));
  const hasBrevo = Boolean((process.env.BREVO_API_KEY || '').trim() && parseSenderIdentity(process.env.BREVO_SENDER || process.env.EMAIL_FROM).email);
  const hasSmtp = Boolean((process.env.SMTP_USER || '').trim() && (process.env.SMTP_PASS || '').trim() && ((process.env.SMTP_HOST || '').trim() || (process.env.SMTP_SERVICE || '').trim() || (process.env.SMTP_USER || '').toLowerCase().includes('@gmail.com')));
  return hasResend || hasBrevo || hasSmtp;
}

/**
 * Sends a notification email when a user has `preferences.emailNotifs` enabled.
 */
function buildNotificationSummary({ text, senderName }) {
  const trimmed = String(text || 'You have a new update in Karyoflow.').trim();
  if (!trimmed) return { plain: 'You have a new update in Karyoflow.', html: escapeHtml('You have a new update in Karyoflow.') };

  const cleanSender = senderName ? String(senderName).trim() : '';
  const startsWithSystemActor = /^(super admin|admin|new client ticket)\b/i.test(trimmed);
  const alreadyContainsSender = cleanSender && trimmed.toLowerCase().startsWith(cleanSender.toLowerCase());

  if (cleanSender && !alreadyContainsSender && !startsWithSystemActor) {
    return {
      plain: `${cleanSender} ${trimmed}`,
      html: `<strong style="color: #0F172A;">${escapeHtml(cleanSender)}</strong> ${escapeHtml(trimmed)}`,
    };
  }

  const normalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return {
    plain: normalized,
    html: escapeHtml(normalized),
  };
}

async function sendNotificationEmail({
  to,
  name,
  type,
  text,
  projectId,
  senderName,
  senderEmail,
  projectName,
  taskTitle,
  taskPriority,
  taskDueDate,
  recipientTimezone,
  meetingTitle,
  meetingStartTime,
  meetingEndTime,
  meetingLink,
}) {
  const safeName = escapeHtml(name || 'there');
  const isMeetingNotification = Boolean(meetingTitle || meetingStartTime);
  const rawType = isMeetingNotification ? 'MEETING' : String(type || 'update').toUpperCase();
  const safeType = escapeHtml(rawType);
  const summary = buildNotificationSummary({ text, senderName });
  const workspaceUrl = resolveWorkspaceUrl();
  const targetUrl = projectId
    ? `${workspaceUrl}/projects/${encodeURIComponent(String(projectId))}`
    : isMeetingNotification
      ? `${workspaceUrl}/meetings`
      : `${workspaceUrl}/dashboard`;
  const safeTargetUrl = escapeHtml(targetUrl);
  const targetTimeZone = resolveDisplayTimeZone(recipientTimezone);

  const actorLabel = rawType === 'ASSIGNMENT' ? 'Assigned by' : isMeetingNotification ? 'Scheduled by' : 'Triggered by';
  const detailRows = [];
  if (senderName) {
    detailRows.push({
      label: actorLabel,
      value: senderEmail ? `${senderName} (${senderEmail})` : senderName,
    });
  }
  if (projectName) {
    detailRows.push({ label: 'Project', value: String(projectName) });
  }
  if (meetingTitle) {
    detailRows.push({ label: 'Meeting', value: String(meetingTitle) });
  }
  if (meetingStartTime) {
    const formattedWindow = formatMeetingWindowInZone(meetingStartTime, meetingEndTime, targetTimeZone);
    if (formattedWindow) {
      detailRows.push({ label: 'When', value: formattedWindow });
    }
  }
  if (meetingLink) {
    detailRows.push({ label: 'Meeting link', value: String(meetingLink) });
  }
  if (taskTitle) {
    detailRows.push({ label: 'Task', value: String(taskTitle) });
  }
  if (taskPriority) {
    const p = String(taskPriority);
    detailRows.push({ label: 'Priority', value: p.charAt(0).toUpperCase() + p.slice(1) });
  }
  if (taskDueDate) {
    const parsedDue = new Date(taskDueDate);
    if (!Number.isNaN(parsedDue.getTime())) {
      detailRows.push({
        label: 'Due date',
        value: parsedDue.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: targetTimeZone,
        }),
      });
    }
  }

  const detailsTableHtml = detailRows.length > 0
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width: 100%; border-collapse: collapse; margin-bottom: 22px; border: 1px solid #E2E8F0; border-radius: 10px; overflow: hidden;">
        ${detailRows.map((row, idx) => `
          <tr>
            <td style="padding: 10px 14px; font-size: 12px; font-weight: 600; color: #64748B; background: #F8FAFC; width: 120px; ${idx > 0 ? 'border-top: 1px solid #E2E8F0;' : ''}">${escapeHtml(row.label)}</td>
            <td style="padding: 10px 14px; font-size: 13px; font-weight: 500; color: #0F172A; background: #FFFFFF; ${idx > 0 ? 'border-top: 1px solid #E2E8F0;' : ''}">${escapeHtml(row.value)}</td>
          </tr>
        `).join('')}
      </table>
    `
    : '';

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Karyoflow Notification</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F6F8FB; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F6F8FB; padding: 36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 520px; background-color: #FFFFFF; border: 1px solid #E3E8EF; border-radius: 12px; overflow: hidden;" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding: 24px 28px; background-color: #0F1E3D; color: #FFFFFF;">
              <div style="font-size: 16px; font-weight: 700;">Karyoflow</div>
              <div style="font-size: 12px; color: #CBD5E1; margin-top: 2px;">Workspace Notification</div>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px;">
              <span style="display: inline-block; padding: 3px 10px; border-radius: 999px; background: #EEF2FF; color: #2547D0; font-size: 11px; font-weight: 600; letter-spacing: 0.05em; margin-bottom: 14px;">${safeType}</span>
              <p style="margin: 0 0 12px; font-size: 14px; color: #475569;">Hi ${safeName},</p>
              <div style="padding: 16px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; font-size: 14px; line-height: 1.6; color: #0F172A; margin-bottom: 18px;">
                ${summary.html}
              </div>
              ${detailsTableHtml}
              <a href="${safeTargetUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 11px 22px; background-color: #2547D0; color: #FFFFFF; font-size: 13px; font-weight: 600; text-decoration: none; border-radius: 8px;">
                ${projectName ? `Open ${escapeHtml(projectName)} →` : isMeetingNotification ? 'Open Meetings →' : 'View in Karyoflow →'}
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 16px 28px; background: #F6F8FB; border-top: 1px solid #E3E8EF; text-align: center; font-size: 11px; color: #64748B;">
              You can turn off email notifications anytime in Settings → Preferences.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

  const detailsText = detailRows.length > 0
    ? `\n${detailRows.map((row) => `${row.label}: ${row.value}`).join('\n')}\n`
    : '\n';

  const textContent = `Karyoflow Notification (${rawType})\n\nHi ${name || 'there'},\n\n${summary.plain}\n${detailsText}\nOpen workspace: ${targetUrl}\n`;
  const subjectSuffix = projectName ? ` · ${projectName}` : '';

  return deliverOtpEmail({
    to,
    name,
    subject: `Karyoflow: ${summary.plain.slice(0, 64)}${subjectSuffix}`,
    htmlContent,
    textContent,
    code: null,
    purposeText: 'workspace notification',
  });
}

function formatEmailDate(value, tz) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: resolveDisplayTimeZone(tz),
  });
}

/**
 * Sends a polished subscription activation / confirmation email with plan & billing details.
 */
async function sendSubscriptionConfirmationEmail({
  to,
  name,
  planName,
  status = 'active',
  amount = 0,
  currency = 'INR',
  billingCycle = 'monthly',
  currentPeriodStart,
  currentPeriodEnd,
  isLifetime = false,
  paymentId,
  orderId,
  paymentMethod,
  grantedByAdmin = false,
  summaryNote,
}) {
  const safeName = escapeHtml(name || 'there');
  const resolvedPlanName = String(planName || (isLifetime ? 'Lifetime VIP' : 'Karyoflow Subscription')).trim();
  const normalizedStatus = String(status || 'active').toLowerCase();
  const isTrial = normalizedStatus === 'trialing';
  const badgeText = isLifetime
    ? '★ Lifetime VIP Active'
    : isTrial
    ? '✓ Trial Activated'
    : '✓ Subscription Confirmed';
  const statusLabel = isLifetime
    ? 'Lifetime VIP'
    : isTrial
    ? 'Trialing'
    : 'Active';
  const currencySymbol = String(currency || 'INR').toUpperCase() === 'INR' ? '₹' : `${String(currency).toUpperCase()} `;
  const numericAmount = Number(amount) || 0;
  const amountLabel = numericAmount > 0
    ? `${currencySymbol}${numericAmount.toLocaleString('en-IN')}`
    : (grantedByAdmin ? 'Complimentary (Admin Grant)' : `${currencySymbol}0`);
  const cycleLabel = isLifetime
    ? 'Lifetime'
    : billingCycle === 'custom'
    ? 'Custom Term'
    : billingCycle
    ? `${String(billingCycle).charAt(0).toUpperCase()}${String(billingCycle).slice(1)}`
    : 'Monthly';
  const startLabel = formatEmailDate(currentPeriodStart);
  const endLabel = isLifetime ? 'Never expires' : formatEmailDate(currentPeriodEnd);

  const detailRows = [
    { label: 'Plan', value: resolvedPlanName },
    { label: 'Status', value: statusLabel },
    { label: numericAmount > 0 ? 'Amount Paid' : 'Billing', value: amountLabel },
    { label: 'Billing Cycle', value: cycleLabel },
  ];
  if (startLabel) detailRows.push({ label: 'Active From', value: startLabel });
  if (endLabel) detailRows.push({ label: 'Valid Until', value: endLabel });
  if (paymentMethod) detailRows.push({ label: 'Payment Method', value: String(paymentMethod) });
  if (paymentId) detailRows.push({ label: 'Transaction ID', value: String(paymentId) });
  if (orderId) detailRows.push({ label: 'Order ID', value: String(orderId) });

  const workspaceUrl = resolveWorkspaceUrl();
  const billingUrl = `${workspaceUrl}/billing`;
  const safeBillingUrl = escapeHtml(billingUrl);
  const safeTo = escapeHtml(to);
  const introText = summaryNote
    ? String(summaryNote)
    : grantedByAdmin
    ? `Your ${resolvedPlanName} access has been activated by a Super Admin and all workspace pages are now unlocked.`
    : `Thank you for subscribing to Karyoflow! Your ${resolvedPlanName} is now active and all workspace features are unlocked for you and your team.`;

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Karyoflow Subscription Confirmed</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F6F8FB; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F6F8FB; padding: 40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 560px; background-color: #FFFFFF; border: 1px solid #E3E8EF; border-radius: 16px; overflow: hidden; box-shadow: 0 8px 24px rgba(15, 30, 61, 0.06);" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding: 36px 36px 28px; text-align: center; background: linear-gradient(135deg, #0F1E3D 0%, #1B356B 100%);">
              <div style="display: inline-block; width: 48px; height: 48px; background-color: #2547D0; border-radius: 12px; line-height: 48px; text-align: center; color: #FFFFFF; font-weight: 700; font-size: 22px; margin-bottom: 14px;">
                K
              </div>
              <div style="margin-bottom: 10px;">
                <span style="display: inline-block; padding: 4px 12px; border-radius: 999px; background-color: rgba(16, 185, 129, 0.18); border: 1px solid rgba(52, 211, 153, 0.35); color: #6EE7B7; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;">
                  ${escapeHtml(badgeText)}
                </span>
              </div>
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #FFFFFF; letter-spacing: -0.02em;">
                ${escapeHtml(resolvedPlanName)}
              </h1>
              <p style="margin: 8px 0 0; font-size: 13px; color: #CBD5E1; line-height: 1.5;">
                Your Karyoflow subscription receipt &amp; activation confirmation
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 32px 36px 28px;">
              <p style="margin: 0 0 12px; font-size: 15px; font-weight: 600; color: #0F172A;">
                Hi ${safeName},
              </p>
              <p style="margin: 0 0 22px; font-size: 14px; line-height: 1.65; color: #475569;">
                ${escapeHtml(introText)}
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width: 100%; border-collapse: collapse; margin-bottom: 24px; border: 1px solid #E2E8F0; border-radius: 10px; overflow: hidden;">
                ${detailRows.map((row, idx) => `
                  <tr>
                    <td style="padding: 10px 14px; font-size: 12px; font-weight: 600; color: #64748B; background: #F8FAFC; width: 140px; ${idx > 0 ? 'border-top: 1px solid #E2E8F0;' : ''}">${escapeHtml(row.label)}</td>
                    <td style="padding: 10px 14px; font-size: 13px; font-weight: 500; color: #0F172A; background: #FFFFFF; ${idx > 0 ? 'border-top: 1px solid #E2E8F0;' : ''}">${escapeHtml(row.value)}</td>
                  </tr>
                `).join('')}
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding: 4px 0 6px;">
                    <a href="${safeBillingUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 26px; background-color: #2547D0; color: #FFFFFF; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 10px; box-shadow: 0 4px 14px rgba(37, 71, 208, 0.3);">
                      View Subscription &amp; Billing →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 18px 36px; background-color: #F6F8FB; border-top: 1px solid #E3E8EF; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #64748B; line-height: 1.5;">
                Confirmation sent to <strong>${safeTo}</strong> • Powered by <strong style="color: #0F1E3D;">Karyoflow</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

  const textContent = `Karyoflow Subscription Confirmation\n\nHi ${name || 'there'},\n\n${introText}\n\n${detailRows.map((row) => `${row.label}: ${row.value}`).join('\n')}\n\nManage billing: ${billingUrl}\n\n— The Karyoflow Team\n`;

  return deliverOtpEmail({
    to,
    name,
    subject: `Karyoflow: ${resolvedPlanName} is now active!`,
    htmlContent,
    textContent,
    code: null,
    purposeText: 'subscription confirmation',
  });
}

module.exports = {
  normalizeSender,
  parseSenderIdentity,
  hasEmailProviderConfigured,
  createTransporter,
  sendPasswordResetEmail,
  sendSignupOtpEmail,
  sendAccountDeleteOtpEmail,
  sendWelcomeEmail,
  sendNotificationEmail,
  sendSubscriptionConfirmationEmail,
};
