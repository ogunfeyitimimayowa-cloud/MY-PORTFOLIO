import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, Save, Shield, Trash2, User } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { formatAuthError, useAuth } from '@/src/contexts/AuthContext';
import { formatBytes, formatDate } from '@/src/lib/utils';
import type { DocuDocument } from '@/src/types/documind';

interface SettingsViewProps {
  documents: DocuDocument[];
}

export function SettingsView({ documents }: SettingsViewProps) {
  const {
    user,
    profile,
    updateProfileName,
    updateUsageLimits,
    updateUserPassword,
    sendResetEmail,
    deleteAccountAndData,
  } = useAuth();

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [savingName, setSavingName] = useState(false);

  const [docLimit, setDocLimit] = useState(String(profile?.documentLimit ?? 25));
  const [storageLimitMb, setStorageLimitMb] = useState(
    String(Math.round((profile?.storageLimitBytes ?? 25 * 1024 * 1024) / (1024 * 1024)))
  );
  const [savingLimits, setSavingLimits] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setDocLimit(String(profile.documentLimit));
      setStorageLimitMb(String(Math.round(profile.storageLimitBytes / (1024 * 1024))));
    }
  }, [profile]);

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );
  const totalBytesUsed = documents.reduce((sum, d) => sum + (d.fileSize || 0), 0);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    try {
      await updateProfileName(fullName);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingName(false);
    }
  };

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDocs = Number(docLimit);
    const parsedMb = Number(storageLimitMb);
    if (!Number.isFinite(parsedDocs) || parsedDocs < 1 || parsedDocs > 500) {
      toast.error('Document limit must be between 1 and 500.');
      return;
    }
    if (!Number.isFinite(parsedMb) || parsedMb < 1 || parsedMb > 1024) {
      toast.error('Storage limit must be between 1 MB and 1024 MB.');
      return;
    }
    setSavingLimits(true);
    try {
      await updateUsageLimits(parsedDocs, parsedMb);
      toast.success('Demo usage limits updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update usage limits.');
    } finally {
      setSavingLimits(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await updateUserPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully.');
    } catch (err) {
      toast.error(formatAuthError(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendReset = async () => {
    if (!user?.email) return;
    try {
      await sendResetEmail(user.email);
      toast.success(`Password reset email sent to ${user.email}.`);
    } catch (err) {
      toast.error(formatAuthError(err));
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeletingAccount(true);
    try {
      await deleteAccountAndData();
      toast.success('Account and all workspace data deleted.');
      setDeleteDialogOpen(false);
    } catch (err) {
      toast.error(formatAuthError(err));
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your profile, account security, configurable demo limits, and workspace data.
        </p>
      </div>

      {/* User Profile */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <User className="h-4 w-4 text-slate-500" />
          <h2 className="font-display text-base font-semibold text-slate-900">User Profile</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="settings-name" className="text-xs font-medium text-slate-700">
                Full Name
              </label>
              <Input
                id="settings-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={120}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Email Address</label>
              <Input value={user?.email ?? ''} disabled className="bg-slate-50 text-slate-600" />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={savingName}>
              <Save className="h-4 w-4" />
              {savingName ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </section>

      {/* Account Information */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Shield className="h-4 w-4 text-slate-500" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Account Information
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-500">Account ID</p>
            <p className="mt-1 font-mono text-xs text-slate-800 truncate">{user?.uid}</p>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-500">Verification Status</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Verified Email
            </p>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-500">Sign-In Method</p>
            <p className="mt-1 text-xs font-medium text-slate-800">
              {user?.providerData?.map((p) => p.providerId).join(', ') || 'Google'}
            </p>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-500">Member Since</p>
            <p className="mt-1 text-xs font-medium text-slate-800 tabular-nums">
              {formatDate(profile?.createdAt)}
            </p>
          </div>
        </div>
      </section>

      {/* Password Management */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-4 w-4 text-slate-500" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Password Management
          </h2>
        </div>

        {hasPasswordProvider ? (
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="new-pass" className="text-xs font-medium text-slate-700">
                  New Password
                </label>
                <Input
                  id="new-pass"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="confirm-pass" className="text-xs font-medium text-slate-700">
                  Confirm Password
                </label>
                <Input
                  id="confirm-pass"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleSendReset}
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                Or send password reset email
              </button>
              <Button type="submit" variant="outline" disabled={savingPassword}>
                {savingPassword ? 'Updating...' : 'Update Password'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-slate-600">
            <p>
              You signed in using Google OAuth. Password changes are managed by your Google Account,
              or you can request a password setup email.
            </p>
            <Button variant="outline" onClick={handleSendReset} className="shrink-0">
              Send Reset Email
            </Button>
          </div>
        )}
      </section>

      {/* Configurable Demo Usage Limits */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Configurable Demo Usage Limits
          </h2>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Currently using {documents.length} documents and {formatBytes(totalBytesUsed)}. Adjust
            workspace quotas below for client demonstrations.
          </p>
        </div>

        <form onSubmit={handleSaveLimits} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="limit-docs" className="text-xs font-medium text-slate-700">
                Max Documents (1–500)
              </label>
              <Input
                id="limit-docs"
                type="number"
                min={1}
                max={500}
                value={docLimit}
                onChange={(e) => setDocLimit(e.target.value)}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="limit-mb" className="text-xs font-medium text-slate-700">
                Storage Limit in MB (1–1024)
              </label>
              <Input
                id="limit-mb"
                type="number"
                min={1}
                max={1024}
                value={storageLimitMb}
                onChange={(e) => setStorageLimitMb(e.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="outline" disabled={savingLimits}>
              {savingLimits ? 'Saving...' : 'Update Limits'}
            </Button>
          </div>
        </form>
      </section>

      {/* Account Deletion */}
      <section className="rounded-xl border border-red-200 bg-red-50/30 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">Delete Account</h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              Permanently delete your account along with all uploaded documents, vector chunks,
              conversations, and profile data. This cannot be undone.
            </p>
          </div>
        </div>
        <div className="flex justify-end">
          <Button variant="destructive" onClick={() => setDeleteDialogOpen(true)}>
            <Trash2 className="h-4 w-4" />
            Delete Account &amp; All Data
          </Button>
        </div>
      </section>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Permanent Account Deletion</DialogTitle>
            <DialogDescription>
              Type <span className="font-mono font-semibold text-slate-900">DELETE</span> below to
              permanently erase your account and all stored documents and chat history.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE to confirm"
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteConfirmText !== 'DELETE' || deletingAccount}
              onClick={handleDeleteAccount}
            >
              {deletingAccount ? 'Deleting...' : 'Permanently Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
