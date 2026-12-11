import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { BadgeCheck, Eye, EyeOff, KeyRound, MailCheck, MessagesSquare, ShieldCheck, Smartphone, Store, User } from 'lucide-react';
import { Seo } from '@/components/ui/Seo';
import { Field, Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { LogoMark } from '@/components/brand/Logo';
import { authService } from '@/services/auth';
import { homeFor, useAuthStore } from '@/store/authStore';
import { emailSchema, nameSchema, phoneSchema } from '@/lib/validators';
import { cn } from '@/lib/formatters';

const passwordSchema = z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number');

/** Only allow same-site relative redirects after login. */
const safeNext = (next) => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

function AuthShell({ title, subtitle, children, aside = 'buyer' }) {
  const points =
    aside === 'seller'
      ? [[Store, 'Free business mini-site & catalogue'], [MessagesSquare, 'Enquiries and buy-leads from across India'], [BadgeCheck, 'Earn a verified-seller badge']]
      : [[ShieldCheck, 'Your number is shared only with matched suppliers'], [MessagesSquare, 'Track enquiries and quotations in one place'], [BadgeCheck, 'Free for buyers — always']];
  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_-24px_rgb(6_39_111/0.3)] md:grid-cols-[1fr_1.1fr]">
        <aside className="relative hidden overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-blue p-8 text-white md:block">
          <div className="absolute -right-16 -bottom-16 size-72 rounded-full bg-cta/25 blur-3xl" aria-hidden />
          <LogoMark onDark className="size-12 rounded-xl ring-1 ring-white/25" />
          <h2 className="mt-6 text-2xl leading-tight font-extrabold">{aside === 'seller' ? 'Sell to customers across India' : 'Shop Global • Live Better'}</h2>
          <ul className="mt-6 space-y-4">
            {points.map(([Icon, text]) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/85"><span className="grid size-9 place-items-center rounded-lg bg-white/10"><Icon className="size-4 text-cta" /></span>{text}</li>
            ))}
          </ul>
          <div className="relative mt-8 overflow-hidden rounded-xl bg-white p-1.5 shadow-lg ring-1 ring-white/20">
            <img src="/brand/zm-banner-960.webp" alt="ZorinMart — Shop Global, Live Better" width="960" height="540" className="w-full rounded-lg" />
          </div>
        </aside>
        <div className="p-6 sm:p-10">
          <h1 className="text-2xl font-extrabold text-navy-800">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

function PasswordInput({ register, name, ...a }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...a} type={show ? 'text' : 'password'} className="pr-10" {...register(name)} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1.5 text-muted hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** Sends already-signed-in visitors away; disabled while a submit is creating the session. */
function RedirectIfAuthed({ disabled }) {
  const { user, status } = useAuthStore();
  const [params] = useSearchParams();
  if (!disabled && status === 'ready' && user) return <Navigate to={safeNext(params.get('next')) || homeFor(user)} replace />;
  return null;
}

// ---------------- Login ----------------
export function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState('password');
  const [otpPhone, setOtpPhone] = useState(null);
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get('next'));
  const done = (data) => {
    toast.success(`Welcome back, ${data.user.name.split(' ')[0]}!`);
    navigate(next || homeFor(data.user), { replace: true });
  };

  const pwForm = useForm({ resolver: zodResolver(z.object({ identifier: z.string().trim().min(3, 'Enter your email or mobile number'), password: z.string().min(1, 'Enter your password') })) });
  const otpForm = useForm({ resolver: zodResolver(z.object({ phone: phoneSchema, code: z.string().optional() })) });

  const onPassword = async (v) => {
    setBusy(true);
    try {
      done(await authService.login(v));
    } catch (e) {
      setBusy(false);
      toast.error(e.message);
    }
  };
  const onOtp = async ({ phone, code }) => {
    try {
      if (!otpPhone) {
        const res = await authService.sendOtp({ phone, purpose: 'login' });
        setOtpPhone(phone);
        toast.success('If this number is registered, a code has been sent.');
        if (res.devCode) toast.info(`Development code: ${res.devCode}`);
        return;
      }
      if (!/^\d{6}$/.test(code || '')) return otpForm.setError('code', { message: 'Enter the 6-digit code' });
      done(await authService.verifyOtp({ phone, code, purpose: 'login' }));
    } catch (e) {
      toast.error(e.message);
    }
  };

  const tab = (m, Icon, label) => (
    <button type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cn('flex flex-1 items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold transition', mode === m ? 'bg-white text-navy-800 shadow-sm' : 'text-muted hover:text-ink')}>
      <Icon className="size-4" /> {label}
    </button>
  );

  return (
    <>
      <Seo title="Sign in" noindex />
      <RedirectIfAuthed disabled={busy} />
      <AuthShell title="Sign in to ZorinMart" subtitle="Manage enquiries, requirements and quotations.">
        <div role="tablist" className="mb-6 flex gap-1 rounded-lg bg-gray-100 p-1">
          {tab('password', KeyRound, 'Password')}
          {tab('otp', Smartphone, 'Mobile OTP')}
        </div>
        {mode === 'password' ? (
          <form onSubmit={pwForm.handleSubmit(onPassword)} noValidate className="space-y-4">
            <Field label="Email or mobile number" required error={pwForm.formState.errors.identifier?.message}>{(a) => <Input {...a} autoComplete="username" {...pwForm.register('identifier')} />}</Field>
            <Field label="Password" required error={pwForm.formState.errors.password?.message}>{(a) => <PasswordInput {...a} autoComplete="current-password" register={pwForm.register} name="password" />}</Field>
            <div className="text-right"><Link to="/forgot-password" className="text-sm font-semibold text-brand-blue hover:underline">Forgot password?</Link></div>
            <Button type="submit" size="lg" loading={pwForm.formState.isSubmitting} className="w-full">Sign in</Button>
          </form>
        ) : (
          <form onSubmit={otpForm.handleSubmit(onOtp)} noValidate className="space-y-4">
            <Field label="Mobile number" required error={otpForm.formState.errors.phone?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} autoComplete="tel-national" disabled={!!otpPhone} {...otpForm.register('phone')} />}</Field>
            {otpPhone && (
              <Field label="6-digit code" required error={otpForm.formState.errors.code?.message} hint={<button type="button" className="font-semibold text-brand-blue" onClick={() => setOtpPhone(null)}>Change number</button>}>
                {(a) => <Input {...a} inputMode="numeric" maxLength={6} autoComplete="one-time-code" className="tracking-[0.5em]" {...otpForm.register('code')} />}
              </Field>
            )}
            <Button type="submit" size="lg" loading={otpForm.formState.isSubmitting} className="w-full">{otpPhone ? 'Verify & sign in' : 'Send code'}</Button>
          </form>
        )}
        <p className="mt-6 text-center text-sm text-muted">New to ZorinMart? <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-cta hover:underline">Create an account</Link></p>
      </AuthShell>
    </>
  );
}

// ---------------- Register ----------------
export function Register() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const role = params.get('role') === 'seller' ? 'seller' : 'buyer';
  const [busy, setBusy] = useState(false);
  const schema = z.object({ name: nameSchema, email: emailSchema, phone: phoneSchema, password: passwordSchema, terms: z.literal(true, { message: 'Please accept the terms to continue' }) });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async ({ terms: _t, ...v }) => {
    setBusy(true);
    try {
      const data = await authService.register({ ...v, role });
      toast.success('Account created! Verify your mobile number to finish.');
      if (data.otp?.devCode) toast.info(`Development code: ${data.otp.devCode}`, { duration: 15000 });
      navigate(`/verify-otp?phone=${v.phone}&next=${encodeURIComponent(safeNext(params.get('next')) || homeFor(data.user))}`, { replace: true });
    } catch (e) {
      setBusy(false);
      toast.error(e.message);
    }
  };

  const roleBtn = (r, Icon, label, text) => (
    <button type="button" aria-pressed={role === r} onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set('role', r); return n; }, { replace: true })} className={cn('flex flex-1 items-start gap-3 rounded-xl border-2 p-3 text-left transition', role === r ? 'border-cta bg-cta-50' : 'border-line hover:border-navy-800')}>
      <Icon className={cn('mt-0.5 size-5', role === r ? 'text-cta' : 'text-muted')} />
      <span><span className="block text-sm font-bold text-ink">{label}</span><span className="block text-xs text-muted">{text}</span></span>
    </button>
  );

  return (
    <>
      <Seo title={role === 'seller' ? 'Register as Seller' : 'Create an account'} noindex />
      <RedirectIfAuthed disabled={busy} />
      <AuthShell title="Create your account" subtitle="It's free and takes under a minute." aside={role}>
        <div className="mb-5 flex gap-3">
          {roleBtn('buyer', User, 'I want to buy', 'Shop from verified sellers')}
          {roleBtn('seller', Store, 'I want to sell', 'Brands, makers and retailers')}
        </div>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={errors.name?.message} className="sm:col-span-2">{(a) => <Input {...a} autoComplete="name" {...register('name')} />}</Field>
          <Field label="Email" required error={errors.email?.message}>{(a) => <Input {...a} type="email" autoComplete="email" {...register('email')} />}</Field>
          <Field label="Mobile number" required error={errors.phone?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={10} autoComplete="tel-national" {...register('phone')} />}</Field>
          <Field label="Password" required error={errors.password?.message} hint="8+ characters with a letter and a number" className="sm:col-span-2">{(a) => <PasswordInput {...a} autoComplete="new-password" register={register} name="password" />}</Field>
          <div className="sm:col-span-2">
            <label className="flex items-start gap-2.5 text-sm text-gray-700">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-navy-800)]" {...register('terms')} />
              <span>I agree to the <Link to="/terms" className="font-semibold text-navy-800 underline">Terms</Link> and <Link to="/privacy" className="font-semibold text-navy-800 underline">Privacy Policy</Link>.</span>
            </label>
            {errors.terms && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{errors.terms.message}</p>}
          </div>
          <Button type="submit" size="lg" loading={isSubmitting} className="sm:col-span-2">{role === 'seller' ? 'Create seller account' : 'Create account'}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">Already registered? <Link to="/login" className="font-semibold text-cta hover:underline">Sign in</Link></p>
      </AuthShell>
    </>
  );
}

// ---------------- Verify OTP ----------------
export function VerifyOTP() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const phone = params.get('phone') || user?.phone || '';
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') })) });
  const [resending, setResending] = useState(false);

  const onSubmit = async ({ code }) => {
    try {
      const data = await authService.verifyOtp({ phone, code, purpose: 'verify_phone' });
      toast.success('Mobile number verified');
      navigate(safeNext(params.get('next')) || homeFor(data.user), { replace: true });
    } catch (e) {
      toast.error(e.message);
    }
  };
  const resend = async () => {
    setResending(true);
    try {
      const res = await authService.sendOtp({ phone, purpose: 'verify_phone' });
      toast.success('A new code has been sent');
      if (res.devCode) toast.info(`Development code: ${res.devCode}`, { duration: 15000 });
    } catch (e) {
      toast.error(e.status === 401 ? 'Please sign in first' : e.message);
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <Seo title="Verify mobile number" noindex />
      <AuthShell title="Verify your mobile number" subtitle={phone ? `Enter the 6-digit code sent to +91 ••••••${phone.slice(-4)}` : 'Sign in to verify your number.'}>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Field label="Verification code" required error={errors.code?.message}>{(a) => <Input {...a} inputMode="numeric" maxLength={6} autoComplete="one-time-code" className="text-center text-lg tracking-[0.6em]" {...register('code')} />}</Field>
          <Button type="submit" size="lg" loading={isSubmitting} className="w-full" disabled={!phone}>Verify</Button>
        </form>
        <div className="mt-5 flex items-center justify-between text-sm">
          <button type="button" onClick={resend} disabled={resending || !phone} className="font-semibold text-brand-blue hover:underline disabled:opacity-50">Resend code</button>
          {user && <Link to={homeFor(user)} className="text-muted hover:text-ink">Skip for now</Link>}
        </div>
        <p className="mt-6 text-xs text-muted">The code is sent by SMS to your registered mobile number and expires in 10 minutes. You can request a new code after 45 seconds.</p>
      </AuthShell>
    </>
  );
}

// ---------------- Forgot / reset password ----------------
export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email: z.string().trim().refine((v) => /^\S+@\S+\.\S+$/.test(v) || /^(\+?91)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, '')),'Enter your email or 10-digit mobile number') })) });
  const onSubmit = async ({ email }) => {
    try {
      await authService.forgotPassword(email);
      setSent(true);
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <>
      <Seo title="Forgot password" noindex />
      <AuthShell title="Reset your password" subtitle="Enter your email or mobile number. We'll email a secure link to set a new password.">
        {sent ? (
          <div className="py-6 text-center" role="status">
            <MailCheck className="mx-auto size-12 text-green-600" />
            <p className="mt-3 font-semibold">Check your inbox</p>
            <p className="mt-1 text-sm text-muted">If an account exists for these details, a reset link valid for 30 minutes has been sent to its email. Not in your inbox? Check the spam / promotions folder.</p>
            <Button to="/login" variant="outline" className="mt-5">Back to sign in</Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <Field label="Email or mobile number" required error={errors.email?.message}>{(a) => <Input {...a} type="text" inputMode="email" autoComplete="username" {...register('email')} />}</Field>
            <Button type="submit" size="lg" loading={isSubmitting} className="w-full">Send reset link</Button>
            <p className="text-center text-sm"><Link to="/login" className="text-muted hover:text-ink">Back to sign in</Link></p>
          </form>
        )}
      </AuthShell>
    </>
  );
}

export function ResetPassword() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const schema = z.object({ password: passwordSchema, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  const onSubmit = async ({ password }) => {
    try {
      await authService.resetPassword({ token, password });
      toast.success('Password updated. Please sign in.');
      navigate('/login', { replace: true });
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <>
      <Seo title="Set a new password" noindex />
      <AuthShell title="Set a new password">
        {!token ? (
          <p className="text-sm text-muted">This link is missing its token. <Link to="/forgot-password" className="font-semibold text-cta">Request a new link</Link>.</p>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <Field label="New password" required error={errors.password?.message}>{(a) => <PasswordInput {...a} autoComplete="new-password" register={register} name="password" />}</Field>
            <Field label="Confirm password" required error={errors.confirm?.message}>{(a) => <PasswordInput {...a} autoComplete="new-password" register={register} name="confirm" />}</Field>
            <Button type="submit" size="lg" loading={isSubmitting} className="w-full">Update password</Button>
          </form>
        )}
      </AuthShell>
    </>
  );
}
