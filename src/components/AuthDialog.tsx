import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { formatAuthError, useAuth } from '@/src/contexts/AuthContext';

interface AuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: 'signin' | 'signup' | 'reset';
  onAuthenticated?: () => void;
}

export function AuthDialog({
  open,
  onOpenChange,
  defaultTab = 'signin',
  onAuthenticated,
}: AuthDialogProps) {
  const {
    user,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendResetEmail,
    resendVerification,
    refreshUser,
    signOut,
  } = useAuth();

  const [tab, setTab] = useState<'signin' | 'signup' | 'reset'>(defaultTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      onOpenChange(false);
      onAuthenticated?.();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await signInWithEmail(email, password);
      onOpenChange(false);
      onAuthenticated?.();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await registerWithEmail(fullName, email, password);
      setNotice(
        'Account created. We sent a verification link to your email address—verify it, then click Refresh Status below.'
      );
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError('Enter your email address to receive a password reset link.');
      return;
    }
    setSubmitting(true);
    try {
      await sendResetEmail(email);
      setNotice('Password reset instructions have been sent to your email address.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRefresh = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await refreshUser();
      onAuthenticated?.();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const awaitingVerification = Boolean(user && !user.emailVerified);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-6">
        <DialogHeader>
          <DialogTitle className="text-xl">
            {awaitingVerification ? 'Verify your email' : 'Access DocuMind AI'}
          </DialogTitle>
          <DialogDescription>
            {awaitingVerification
              ? 'Your workspace is protected until your email address is confirmed.'
              : 'Sign in or create an account to upload documents and query your private library.'}
          </DialogDescription>
        </DialogHeader>

        {awaitingVerification ? (
          <div className="space-y-4 pt-2">
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-sm text-slate-700">
              <div className="flex items-start gap-3">
                <Mail className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-900">
                    Verification pending for {user?.email}
                  </p>
                  <p className="mt-1 text-slate-600">
                    Open the verification email we sent, click the link, then refresh your session.
                  </p>
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                {notice}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <Button onClick={handleVerifyRefresh} disabled={submitting} variant="primary">
                <RefreshCw className="h-4 w-4" />
                I&apos;ve Verified — Continue
              </Button>
              <Button
                variant="outline"
                disabled={submitting}
                onClick={async () => {
                  setError(null);
                  setSubmitting(true);
                  try {
                    await resendVerification();
                    setNotice('Verification email resent.');
                  } catch (err) {
                    setError(formatAuthError(err));
                  } finally {
                    setSubmitting(false);
                  }
                }}
              >
                Resend Verification Email
              </Button>
              <Button variant="ghost" onClick={() => void signOut()}>
                Use a different account
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5 pt-1">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full border-slate-300 bg-white font-medium text-slate-900 hover:bg-slate-50"
              onClick={handleGoogle}
              disabled={submitting}
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </Button>

            <div className="relative flex items-center">
              <div className="grow border-t border-slate-200" />
              <span className="mx-3 text-xs text-slate-400">or with email</span>
              <div className="grow border-t border-slate-200" />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 leading-relaxed"
              >
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{notice}</span>
              </div>
            )}

            <Tabs
              value={tab}
              onValueChange={(v) => {
                setTab(v as 'signin' | 'signup' | 'reset');
                setError(null);
                setNotice(null);
              }}
            >
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="signin">Sign In</TabsTrigger>
                <TabsTrigger value="signup">Register</TabsTrigger>
                <TabsTrigger value="reset">Reset</TabsTrigger>
              </TabsList>

              <TabsContent value="signin">
                <form onSubmit={handleSignIn} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700" htmlFor="signin-email">
                      Work Email
                    </label>
                    <Input
                      id="signin-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700" htmlFor="signin-pass">
                      Password
                    </label>
                    <Input
                      id="signin-pass"
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                    <Lock className="h-4 w-4" />
                    {submitting ? 'Signing in...' : 'Sign In'}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup">
                <form onSubmit={handleSignUp} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700" htmlFor="signup-name">
                      Full Name
                    </label>
                    <Input
                      id="signup-name"
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="Elena Vance"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700" htmlFor="signup-email">
                      Work Email
                    </label>
                    <Input
                      id="signup-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700" htmlFor="signup-pass">
                      Password (min. 6 characters)
                    </label>
                    <Input
                      id="signup-pass"
                      type="password"
                      required
                      autoComplete="new-password"
                      placeholder="Create a password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                    <ArrowRight className="h-4 w-4" />
                    {submitting ? 'Creating account...' : 'Create Free Account'}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="reset">
                <form onSubmit={handleReset} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700" htmlFor="reset-email">
                      Account Email
                    </label>
                    <Input
                      id="reset-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="default" className="w-full" disabled={submitting}>
                    {submitting ? 'Sending link...' : 'Send Password Reset Link'}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500 pt-1">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
              <span>Private workspace · Per-user isolated document index</span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
