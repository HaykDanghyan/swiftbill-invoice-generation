const twilio = require("twilio");
const nodemailer = require("nodemailer");
const { normalizePhone } = require("../util");

const TWILIO_PHONE = process.env.TWILIO_PHONE_NUMBER || "";
const MESSAGING_SERVICE_SID = process.env.TWILIO_MESSAGING_SERVICE_SID || "";

const GMAIL_USER = process.env.GMAIL_USER || "";
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD || "";

// Gmail SMTP delivers real emails in Stripe test mode without owning a domain.
const mailTransport =
  GMAIL_USER && GMAIL_APP_PASSWORD
    ? nodemailer.createTransport({
        service: "gmail",
        auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
      })
    : null;

const twilioClient =
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN
    ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
    : null;

async function sendSms(to, body) {
  const recipient = normalizePhone(to);
  if (!recipient) throw new Error("Missing phone number");
  if (!twilioClient) throw new Error("Twilio not configured");

  const payload = MESSAGING_SERVICE_SID
    ? { body, messagingServiceSid: MESSAGING_SERVICE_SID, to: recipient }
    : { body, from: TWILIO_PHONE, to: recipient };

  const message = await twilioClient.messages.create(payload);
  console.log(`✓ SMS → ${recipient} (${message.status}) ${message.sid}`);
  return { sid: message.sid, status: message.status, to: recipient };
}

async function sendEmail({ to, subject, html, text }) {
  if (!to) throw new Error("Missing recipient email");
  if (!mailTransport) {
    throw new Error(
      "Email not configured (set GMAIL_USER and GMAIL_APP_PASSWORD in .env)"
    );
  }

  // Gmail forces the From to the authenticated account, so use it directly.
  const from = `SwiftBill <${GMAIL_USER}>`;
  const info = await mailTransport.sendMail({ from, to, subject, html, text });
  console.log(`✓ Email → ${to} (${info.messageId})`);
  return { id: info.messageId };
}

module.exports = { sendSms, sendEmail, twilioClient, TWILIO_PHONE };
