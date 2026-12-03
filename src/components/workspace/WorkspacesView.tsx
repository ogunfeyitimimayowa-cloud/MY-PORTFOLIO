import React, { useState } from 'react';
import {
  Check,
  FolderKanban,
  Mail,
  Pencil,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  acceptWorkspaceInvite,
  createWorkspace,
  deleteWorkspace,
  inviteWorkspaceMember,
  removeWorkspaceMember,
  syncWorkspaceDocumentAccess,
  updateInviteStatus,
  updateWorkspaceDetails,
  updateWorkspaceMemberRole,
} from '@/src/services/documindStore';
import {
  DOCUMENT_CATEGORIES,
  type DocuDocument,
  type DocumentCategory,
  type PlanDefinition,
  type Workspace,
  type WorkspaceInvite,
} from '@/src/types/documind';

interface WorkspacesViewProps {
  workspaces: Workspace[];
  invites: WorkspaceInvite[];
  documents: DocuDocument[];
  activePlan?: PlanDefinition | null;
  onViewDocument: (doc: DocuDocument) => void;
}

export function WorkspacesView({
  workspaces,
  invites,
  documents,
  activePlan,
  onViewDocument,
}: WorkspacesViewProps) {
  const { user, profile } = useAuth();
  const [selectedWsId, setSelectedWsId] = useState<string | null>(workspaces[0]?.id ?? null);

  const [createOpen, setCreateOpen] = useState(false);
  const [wsName, setWsName] = useState('');
  const [wsCategory, setWsCategory] = useState<DocumentCategory>('Projects');
  const [wsDesc, setWsDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingWs, setEditingWs] = useState<Workspace | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<DocumentCategory>('General');
  const [editDesc, setEditDesc] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('viewer');
  const [inviting, setInviting] = useState(false);

  const activeWorkspace = workspaces.find((w) => w.id === selectedWsId) ?? workspaces[0] ?? null;
  const userEmailLower = (user?.email ?? '').trim().toLowerCase();

  const incomingInvites = invites.filter(
    (inv) => inv.status === 'pending' && inv.invitedEmail === userEmailLower
  );

  const ownedCount = workspaces.filter((w) => w.ownerId === user?.uid).length;
  const maxWorkspaces = activePlan?.maxWorkspaces ?? 2;

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !wsName.trim()) return;
    if (ownedCount >= maxWorkspaces) {
      toast.error(
        `Your ${activePlan?.name ?? 'Free'} plan allows up to ${maxWorkspaces} owned workspaces.`
      );
      return;
    }
    setCreating(true);
    try {
      const id = await createWorkspace({
        ownerUid: user.uid,
        ownerEmail: user.email ?? '',
        name: wsName,
        category: wsCategory,
        description: wsDesc,
      });
      setSelectedWsId(id);
      setCreateOpen(false);
      setWsName('');
      setWsDesc('');
      toast.success('Workspace created.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create workspace.');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWs || !editName.trim()) return;
    setSavingEdit(true);
    try {
      await updateWorkspaceDetails(editingWs.id, {
        name: editName,
        category: editCategory,
        description: editDesc,
      });
      setEditingWs(null);
      toast.success('Workspace updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update workspace.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteWorkspace = async (ws: Workspace) => {
    try {
      await deleteWorkspace(ws.id);
      if (selectedWsId === ws.id) {
        setSelectedWsId(null);
      }
      toast.success(`Workspace "${ws.name}" deleted.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete workspace.');
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeWorkspace || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      await inviteWorkspaceMember({
        workspace: activeWorkspace,
        invitedByUid: user.uid,
        invitedByName: profile?.fullName || user.email || 'Workspace Owner',
        invitedEmail: inviteEmail,
        role: inviteRole,
      });
      setInviteEmail('');
      toast.success(`Invitation sent to ${inviteEmail.trim()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send invitation.');
    } finally {
      setInviting(false);
    }
  };

  const handleAcceptInvite = async (inv: WorkspaceInvite) => {
    if (!user) return;
    try {
      const targetWs = workspaces.find((w) => w.id === inv.workspaceId);
      await acceptWorkspaceInvite(inv, targetWs, user);
      if (targetWs) {
        await syncWorkspaceDocumentAccess(
          {
            ...targetWs,
            memberIds: Array.from(new Set([...targetWs.memberIds, user.uid])),
          },
          documents,
          user.uid
        );
      }
      setSelectedWsId(inv.workspaceId);
      toast.success(`Joined "${inv.workspaceName}" as ${inv.role}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to accept invitation.');
    }
  };

  const isOwner = Boolean(activeWorkspace && user && activeWorkspace.ownerId === user.uid);
  const wsDocs = activeWorkspace
    ? documents.filter((d) => d.workspaceId === activeWorkspace.id)
    : [];
  const wsPendingInvites = activeWorkspace
    ? invites.filter((i) => i.workspaceId === activeWorkspace.id && i.status === 'pending')
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Knowledge-Base Workspaces
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            Organize documents by department and collaborate securely with role-based permissions (
            {ownedCount}/{maxWorkspaces} workspaces owned).
          </p>
        </div>

        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New Workspace
        </Button>
      </div>

      {/* Incoming Team Invitations */}
      {incomingInvites.length > 0 && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1E3A8A]">
            <Mail className="h-4 w-4" />
            Pending Workspace Invitations ({incomingInvites.length})
          </div>
          <div className="space-y-2">
            {incomingInvites.map((inv) => (
              <div
                key={inv.id}
                className="rounded-lg border border-blue-200/80 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {inv.workspaceName}{' '}
                    <span className="text-xs font-normal text-slate-500">({inv.category})</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Invited by {inv.invitedByName} · Role:{' '}
                    <span className="font-medium capitalize text-slate-700">{inv.role}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void updateInviteStatus(inv.id, 'declined')}
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => void handleAcceptInvite(inv)}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accept &amp; Join
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {workspaces.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <FolderKanban className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No shared workspaces yet
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Create workspaces for Finance, Legal, HR, Research, or Client Projects to organize
            files and invite teammates with viewer or editor permissions.
          </p>
          <Button variant="primary" className="mt-5" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Your First Workspace
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Workspace Selector List */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden self-start">
            <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Your Workspaces ({workspaces.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {workspaces.map((ws) => {
                const selected = activeWorkspace?.id === ws.id;
                const role = ws.memberRoles?.[user?.uid ?? ''] ?? 'viewer';
                const docCount = documents.filter((d) => d.workspaceId === ws.id).length;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => setSelectedWsId(ws.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      selected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {ws.name}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500 capitalize shrink-0">
                        {role}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {ws.category} · {ws.memberIds.length} member
                      {ws.memberIds.length === 1 ? '' : 's'} · {docCount} doc
                      {docCount === 1 ? '' : 's'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Workspace Management */}
          {activeWorkspace && (
            <div className="lg:col-span-8 space-y-6">
              {/* Header Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
                      <FolderKanban className="h-3.5 w-3.5" />
                      <span>{activeWorkspace.category}</span>
                    </div>
                    <h2 className="mt-1 font-display text-xl font-bold text-[#0F172A]">
                      {activeWorkspace.name}
                    </h2>
                    {activeWorkspace.description && (
                      <p className="mt-1 text-sm text-slate-600">{activeWorkspace.description}</p>
                    )}
                  </div>

                  {isOwner && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingWs(activeWorkspace);
                          setEditName(activeWorkspace.name);
                          setEditCategory(activeWorkspace.category);
                          setEditDesc(activeWorkspace.description);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:bg-red-50"
                        onClick={() => void handleDeleteWorkspace(activeWorkspace)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  )}
                </div>

                {/* Workspace Documents */}
                <div className="pt-4 border-t border-slate-200 space-y-2.5">
                  <p className="text-xs font-medium text-slate-500">
                    Assigned Documents ({wsDocs.length})
                  </p>
                  {wsDocs.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No documents assigned here yet. Upload files in My Documents and select this
                      workspace.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {wsDocs.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onViewDocument(d)}
                          className="rounded-lg border border-slate-200 bg-slate-50/50 hover:bg-slate-50 px-3 py-2 text-left transition-colors cursor-pointer"
                        >
                          <p className="text-xs font-medium text-slate-900 truncate">{d.fileName}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {d.category ?? 'General'} · {d.pageCount} pages
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Members & Access Control */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-slate-500" />
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Team Members &amp; Permissions ({activeWorkspace.memberIds.length})
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Shield className="h-3.5 w-3.5 text-emerald-600" />
                    Strict ACL enforced
                  </span>
                </div>

                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {activeWorkspace.memberIds.map((memberUid) => {
                    const email = activeWorkspace.memberEmails?.[memberUid] || memberUid;
                    const role = activeWorkspace.memberRoles?.[memberUid] || 'viewer';
                    const isWsOwner = memberUid === activeWorkspace.ownerId;
                    return (
                      <div
                        key={memberUid}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate">{email}</p>
                          <p className="text-xs text-slate-500 capitalize">
                            {isWsOwner ? 'Owner (Full Access)' : role}
                          </p>
                        </div>

                        {isOwner && !isWsOwner && (
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Role for ${email}`}
                              value={role}
                              onChange={(e) =>
                                void updateWorkspaceMemberRole(
                                  activeWorkspace,
                                  memberUid,
                                  e.target.value as 'editor' | 'viewer'
                                ).then(() => toast.success('Member role updated.'))
                              }
                              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
                            >
                              <option value="viewer">Viewer</option>
                              <option value="editor">Editor</option>
                            </select>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600 h-8 px-2"
                              onClick={() =>
                                void removeWorkspaceMember(
                                  activeWorkspace,
                                  memberUid,
                                  documents
                                ).then(() => toast.success('Member removed & access revoked.'))
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Invite Teammate Form (Owner only) */}
                {isOwner && (
                  <form
                    onSubmit={handleSendInvite}
                    className="pt-4 border-t border-slate-200 space-y-3"
                  >
                    <p className="text-xs font-medium text-slate-700">Invite Team Member</p>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <Input
                        type="email"
                        placeholder="colleague@company.com"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        required
                        className="flex-1"
                      />
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as 'editor' | 'viewer')}
                        className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
                      >
                        <option value="viewer">Viewer (Read &amp; Ask AI)</option>
                        <option value="editor">Editor (Upload &amp; Edit)</option>
                      </select>
                      <Button type="submit" variant="primary" disabled={inviting}>
                        <UserPlus className="h-4 w-4" />
                        {inviting ? 'Sending...' : 'Send Invite'}
                      </Button>
                    </div>
                  </form>
                )}

                {wsPendingInvites.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-medium text-slate-500">
                      Pending Sent Invitations ({wsPendingInvites.length})
                    </p>
                    <div className="space-y-1.5">
                      {wsPendingInvites.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="text-slate-700">
                            {inv.invitedEmail} ·{' '}
                            <span className="capitalize font-medium">{inv.role}</span>
                          </span>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateInviteStatus(inv.id, 'revoked').then(() =>
                                  toast.success('Invitation revoked.')
                                )
                              }
                              className="text-red-600 hover:underline cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Workspace Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Knowledge Workspace</DialogTitle>
            <DialogDescription>
              Group documents by team or domain and invite members with explicit access controls.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateWorkspace} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Workspace Name</label>
              <Input
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                placeholder="e.g., Q4 Legal & Vendor Contracts"
                maxLength={120}
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Default Category</label>
              <select
                value={wsCategory}
                onChange={(e) => setWsCategory(e.target.value as DocumentCategory)}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Description (Optional)</label>
              <Textarea
                rows={2}
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                placeholder="Scope and purpose of this workspace..."
                maxLength={400}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={creating}>
                {creating ? 'Creating...' : 'Create Workspace'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Workspace Dialog */}
      <Dialog open={Boolean(editingWs)} onOpenChange={(o) => !o && setEditingWs(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Workspace</DialogTitle>
            <DialogDescription>Update workspace name, category, and description.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Workspace Name</label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={120}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Category</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as DocumentCategory)}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Description</label>
              <Textarea
                rows={2}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                maxLength={400}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingWs(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={savingEdit}>
                {savingEdit ? 'Saving...' : 'Save Workspace'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
