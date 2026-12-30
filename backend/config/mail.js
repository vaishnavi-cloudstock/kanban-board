const nodemailer = require("nodemailer");

let transport;

async function sendOtp(email, otp) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error("Missing SMTP configuration");
  }

  const port = Number(SMTP_PORT || 587);
  transport ??= nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10000,
    socketTimeout: 20000,
  });

  await transport.sendMail({
    from: SMTP_FROM || SMTP_USER,
    to: email,
    subject: "Your verification code",
    text: `Your verification code is ${otp}. It expires in 5 minutes. Never share this code. If you didn't request it, ignore this email.`,
  });
}

module.exports = { sendOtp };

