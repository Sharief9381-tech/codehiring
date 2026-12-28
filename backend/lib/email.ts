/**
 * Email utility - Gmail SMTP via nodemailer with explicit connection/socket timeouts.
 * Does NOT auto-retry sendMail to prevent duplicate OTP/reset emails.
 */
const SMTP_CONNECTION_TIMEOUT_MS = 10_000
const SMTP_GREETING_TIMEOUT_MS = 10_000
const SMTP_SOCKET_TIMEOUT_MS = 15_000

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string
  subject: string
  html: string
}): Promise<{ success: boolean; error?: string }> {
  const disableRaw = String(process.env.DISABLE_OUTBOUND_EMAIL ?? "").trim().toLowerCase()
  if (disableRaw === "true" || disableRaw === "1" || disableRaw === "yes") {
    return { success: false, error: "Outbound email is temporarily paused for maintenance" }
  }

  const gmailUser = process.env.GMAIL_USER || process.env.EMAIL_USER
  const gmailPass = process.env.GMAIL_APP_PASSWORD || process.env.EMAIL_PASS

  if (!gmailUser || !gmailPass) {
    console.error("[EMAIL] SMTP credentials not configured")
    return { success: false, error: "Email service not configured" }
  }

  try {
    const nodemailer = await import("nodemailer")
    const transporter = nodemailer.default.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
      greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
      socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
      auth: {
        user: gmailUser,
        pass: gmailPass.replace(/\s/g, ""),
      },
    })

    await transporter.sendMail({
      from: `"CodeHiring" <${gmailUser}>`,
      to,
      subject,
      html,
    })

    return { success: true }
  } catch (e: unknown) {
    const errName = e instanceof Error ? e.name : "UnknownError"
    console.error(`[EMAIL] SMTP send failed: ${errName}`)
    return { success: false, error: "Email send failed" }
  }
}

export function otpEmailHtml(otp: string, name?: string): string {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family:'Segoe UI',Arial,sans-serif;background:#0f0f11;color:#f8f8f8;margin:0;padding:0">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:500px;margin:40px auto;background:#1a1a1f;border:1px solid #2a2a35;border-radius:16px;overflow:hidden">
    <tr>
      <td style="background:linear-gradient(135deg,#7c3aed,#4f46e5);padding:32px;text-align:center">
        <h1 style="margin:0;font-size:22px;font-weight:800;color:#fff;letter-spacing:-0.5px">CodeHiring</h1>
        <p style="margin:6px 0 0;font-size:13px;color:rgba(255,255,255,0.75)">Email Verification</p>
      </td>
    </tr>
    <tr>
      <td style="padding:32px">
        <p style="margin:0 0 8px;font-size:15px;color:#d1d5db">Hi${name ? " " + name : ""},</p>
        <p style="margin:0 0 28px;font-size:14px;color:#9ca3af;line-height:1.6">Your CodeHiring verification code is:</p>
        <div style="background:#111118;border:1px solid #2a2a35;border-radius:12px;padding:24px;text-align:center;margin-bottom:24px">
          <span style="font-size:40px;font-weight:900;letter-spacing:12px;color:#818cf8;font-family:monospace">${otp}</span>
        </div>
        <p style="margin:0 0 8px;font-size:13px;color:#6b7280;text-align:center">This code expires in <strong style="color:#f8f8f8">5 minutes</strong>.</p>
        <p style="margin:0;font-size:13px;color:#6b7280;text-align:center">If you didn't request this, you can safely ignore it.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 32px 24px;border-top:1px solid #2a2a35;text-align:center">
        <p style="margin:0;font-size:11px;color:#4b5563">&copy; 2026 CodeHiring &middot; Where Coding Skills Meet Opportunities</p>
      </td>
    </tr>
  </table>
</body>
</html>`
}
