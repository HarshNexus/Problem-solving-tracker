import nodemailer from 'nodemailer';

export async function sendOtpEmail(to: string, otp: string) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    if (process.env.NODE_ENV === 'production') throw new Error('SMTP is not configured');
    console.log(`[dev] SMTP not configured. OTP for ${to}: ${otp}`); // local development only
    return;
  }
  const port = Number(SMTP_PORT ?? 465);
  await nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } })
    .sendMail({ from: SMTP_FROM ?? SMTP_USER, to, subject: 'Your DSA Tracker verification code', text: `Your verification code is ${otp}. It expires in 10 minutes. If you did not sign up, ignore this email.` });
}
