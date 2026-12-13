import express, { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { User } from '../models/User';
import { sendOtpEmail } from '../services/mailer';
import { AuthRequest, requireAuth } from '../middleware/auth';
const router = Router();
const credentials = z.object({ email: z.email(), password: z.string().min(8).max(128) });
const registration = credentials.extend({ name: z.string().trim().min(1, 'Name is required').max(80, 'Name must be 80 characters or fewer') });
const ROUNDS = 10;
const tokenFor = (id: string) => jwt.sign({ userId: id }, process.env.JWT_SECRET!, { expiresIn: '7d' });
const hashOtp = (email: string, otp: string) => createHmac('sha256', process.env.JWT_SECRET!).update(`${email}:${otp}`).digest('hex');
const verification = z.object({ email: z.email(), otp: z.string().regex(/^\d{6}$/), password: z.string().min(8).max(128), signupToken: z.string() });
const bad = (res: express.Response, status: number, code: string, message: string) => res.status(status).json({ success:false,error:{code,message} });
const otpLimit = (limit: number) => rateLimit({ windowMs: 15 * 60 * 1000, limit });
// Nothing is stored until the code is confirmed: the pending sign-up lives only in a short-lived signed token held by the browser.
// Step 1: validate and email a 6-digit code.
router.post('/register', otpLimit(10), async (req, res, next) => { try {
  const input = registration.parse(req.body); const email = input.email.toLowerCase();
  if (await User.exists({ email })) return bad(res, 409, 'EMAIL_EXISTS', 'Email already registered');
  const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await sendOtpEmail(email, otp);
  const signupToken = jwt.sign({ purpose: 'signup', email, name: input.name, otpHash: hashOtp(email, otp) }, process.env.JWT_SECRET!, { expiresIn: '10m' });
  res.status(202).json({ success:true,data:{ email, signupToken } });
} catch(e) { next(e); } });
// Step 2: confirm the code, then create the user and sign in.
router.post('/register/verify', otpLimit(10), async (req, res, next) => { try {
  const input = verification.parse(req.body); const email = input.email.toLowerCase();
  let pending: Record<string, string | undefined>;
  try { const payload = jwt.verify(input.signupToken, process.env.JWT_SECRET!); if (typeof payload === 'string') throw new Error(); pending = payload as Record<string, string | undefined>; }
  catch { return bad(res, 400, 'OTP_EXPIRED', 'Code expired. Please request a new one'); }
  if (pending.purpose !== 'signup' || pending.email !== email || !pending.name || !pending.otpHash) return bad(res, 400, 'OTP_EXPIRED', 'Code expired. Please request a new one');
  const given = Buffer.from(hashOtp(email, input.otp)), expected = Buffer.from(pending.otpHash);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return bad(res, 400, 'OTP_INVALID', 'Incorrect code');
  if (await User.exists({ email })) return bad(res, 409, 'EMAIL_EXISTS', 'Email already registered');
  const user = await User.create({ name: pending.name, email, passwordHash: await bcrypt.hash(input.password, ROUNDS) });
  res.status(201).json({ success:true,data:{ token:tokenFor(user.id), user:{ id:user.id,name:user.name,email:user.email } } });
} catch(e) { next(e); } });
// Forgot password: same stateless flow. The reply is identical whether or not the email has an account, so it can't be used to probe for users.
// The token carries a fingerprint of the current password hash, so it stops working once the password has been changed.
const fingerprint = (passwordHash: string) => createHmac('sha256', process.env.JWT_SECRET!).update(passwordHash).digest('hex').slice(0, 16);
router.post('/forgot-password', otpLimit(10), async (req, res, next) => { try {
  const { email: raw } = z.object({ email: z.email() }).parse(req.body); const email = raw.toLowerCase();
  const user = await User.findOne({ email }).select('+passwordHash');
  const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
  if (user) await sendOtpEmail(email, otp);
  const resetToken = jwt.sign({ purpose: 'reset', email, otpHash: hashOtp(email, otp), pwd: fingerprint(user?.passwordHash ?? '') }, process.env.JWT_SECRET!, { expiresIn: '10m' });
  res.status(202).json({ success:true,data:{ email, resetToken } });
} catch(e) { next(e); } });
router.post('/reset-password', otpLimit(10), async (req, res, next) => { try {
  const input = z.object({ email: z.email(), otp: z.string().regex(/^\d{6}$/), newPassword: z.string().min(8).max(128), resetToken: z.string() }).parse(req.body); const email = input.email.toLowerCase();
  let pending: Record<string, string | undefined>;
  try { const payload = jwt.verify(input.resetToken, process.env.JWT_SECRET!); if (typeof payload === 'string') throw new Error(); pending = payload as Record<string, string | undefined>; }
  catch { return bad(res, 400, 'OTP_EXPIRED', 'Code expired. Please request a new one'); }
  const user = await User.findOne({ email }).select('+passwordHash');
  if (pending.purpose !== 'reset' || pending.email !== email || !pending.otpHash || !user || pending.pwd !== fingerprint(user.passwordHash)) return bad(res, 400, 'OTP_EXPIRED', 'Code expired. Please request a new one');
  const given = Buffer.from(hashOtp(email, input.otp)), expected = Buffer.from(pending.otpHash);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return bad(res, 400, 'OTP_INVALID', 'Incorrect code');
  await User.updateOne({ _id: user._id }, { passwordHash: await bcrypt.hash(input.newPassword, ROUNDS) });
  res.json({ success:true,data:{} });
} catch(e) { next(e); } });
router.post('/login', async (req,res,next) => { try { const input=credentials.parse(req.body); const t0=performance.now(); const user=await User.findOne({email:input.email.toLowerCase()}).select('+passwordHash'); const t1=performance.now(); const ok=!!user && await bcrypt.compare(input.password,user.passwordHash); res.setHeader('Server-Timing',`db;dur=${(t1-t0).toFixed(0)}, bcrypt;dur=${(performance.now()-t1).toFixed(0)}, rounds;desc="${user?bcrypt.getRounds(user.passwordHash):0}"`); if(!ok) return res.status(401).json({success:false,error:{code:'INVALID_CREDENTIALS',message:'Invalid email or password'}}); if(bcrypt.getRounds(user.passwordHash)>ROUNDS)bcrypt.hash(input.password,ROUNDS).then(h=>User.updateOne({_id:user._id},{passwordHash:h})).catch(()=>{}); res.json({success:true,data:{token:tokenFor(user.id),user:{id:user.id,name:user.name,email:user.email}}}); } catch(e){next(e);} });
router.get('/me', requireAuth, async (req:AuthRequest,res,next)=>{try{const user=await User.findById(req.userId); if(!user)return res.status(401).end(); res.json({success:true,data:{user:{id:user.id,name:user.name,email:user.email}}});}catch(e){next(e);}});
router.post('/logout', (_req,res)=>res.json({success:true,data:{}}));
export default router;
