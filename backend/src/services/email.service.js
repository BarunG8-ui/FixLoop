function getTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) throw new Error("Institutional SMTP is not configured");
  const port = Number(SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT must be a valid TCP port");
  let nodemailer;
  try { nodemailer = require("nodemailer"); } catch { throw new Error("Nodemailer is not installed. Run npm install nodemailer in backend before enabling email delivery."); }
  const secure = process.env.SMTP_SECURE === undefined ? port === 465 : String(process.env.SMTP_SECURE).toLowerCase() === "true";
  return nodemailer.createTransport({ host: SMTP_HOST, port, secure, auth: { user: SMTP_USER, pass: SMTP_PASS } });
}

const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function sendInstitutionalEmail({ to, subject, title, message, actionUrl, actionLabel = "Continue securely" }) {
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  const html = `<!doctype html><html><body style="margin:0;background:#f3f6f4;font:16px Arial,sans-serif;color:#1f2933"><table role="presentation" width="100%"><tr><td align="center" style="padding:36px 16px"><table role="presentation" width="600" style="max-width:600px;background:white;border:1px solid #dce5df;border-radius:10px"><tr><td style="padding:28px 32px;background:#123c32;color:white"><strong style="font-size:20px">FixLoop</strong><div style="font-size:12px;margin-top:6px;color:#dce9e2">INSTITUTIONAL SERVICES</div></td></tr><tr><td style="padding:32px"><h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(title)}</h1><p style="line-height:1.6">${escapeHtml(message)}</p>${actionUrl ? `<p style="margin:28px 0"><a href="${escapeHtml(actionUrl)}" style="background:#17634f;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none">${escapeHtml(actionLabel)}</a></p>` : ""}<p style="font-size:13px;color:#64746c">If you did not expect this message, contact your institution’s administrator.</p></td></tr></table></td></tr></table></body></html>`;
  return getTransport().sendMail({ from, to, subject, text: `${title}\n\n${message}${actionUrl ? `\n\n${actionLabel}: ${actionUrl}` : ""}`, html });
}

module.exports = { sendInstitutionalEmail };
