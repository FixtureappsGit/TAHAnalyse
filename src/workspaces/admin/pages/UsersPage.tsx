/**
 * UsersPage — admin user CRUD.
 * Ported from AlgoHopperBot users.component.
 *
 * Uses EntityPage for table + CRUD modal + confirm dialog.
 * Columns: Name, Email, Phone, Status (active/inactive).
 * Row actions: Edit, Activate/Deactivate, Delete.
 * Add modal: name, email, phone, subscription_upto, password.
 * Edit modal: name, email, phone, subscription_upto (no password).
 *
 * Fixes:
 * - Inc-6: pagination wired (though Angular never sent pagination params —
 *   listAccounts returns all users. If backend supports it, add params later.)
 * - Gap-5 pattern: ConfirmDialog uses direct onConfirm callback.
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  UserCheck,
  UserX,
  Edit,
  Trash2,
  AlertTriangle,
  TrendingUp,
  Building2,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EntityTable,
  EntityPage,
  PageHeader,
  StatusBadge,
  ConfirmDialog,
  type EntityTableColumn,
} from "@/workspaces/shared";
import {
  accountApi,
  type Account,
  type AddAccountDTO,
  type UpdateAccountDTO,
} from "@/services/api/account.api";
import { notify } from "@/workspaces/shared";
import { useAuth } from "@/contexts/AuthContext";

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // ── Data ─────────────────────────────────────────────────────────────────
  const { data: accountsData, isLoading } = useQuery({
    queryKey: ["accounts", page, pageSize],
    queryFn: () => accountApi.listAccounts({ page, page_size: pageSize }),
  });

  const accounts = accountsData?.accounts ?? [];
  const totalCount = accountsData?.total_count ?? 0;

  const addMutation = useMutation({
    mutationFn: accountApi.addAccount,
    onSuccess: () => {
      notify.success("User added successfully");
      qc.invalidateQueries({ queryKey: ["accounts"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: accountApi.updateAccount,
    onSuccess: () => {
      notify.success("User updated successfully");
      qc.invalidateQueries({ queryKey: ["accounts"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => accountApi.deleteAccount(id, false),
    onSuccess: () => {
      notify.success("User deleted successfully");
      qc.invalidateQueries({ queryKey: ["accounts"] });
    },
  });

  const activateMutation = useMutation({
    mutationFn: ({ id, state }: { id: string; state: number }) =>
      accountApi.activateAccount(id, state),
    onSuccess: (_data, vars) => {
      notify.success(vars.state === 1 ? "User Activated" : "User Deactivated");
      qc.invalidateQueries({ queryKey: ["accounts"] });
    },
  });

  // ── Local state ───────────────────────────────────────────────────────────
  const [editing, setEditing] = useState<Account | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    destructive: boolean;
    confirmLabel: string;
  }>({
    open: false,
    title: "",
    description: "",
    onConfirm: () => { },
    destructive: false,
    confirmLabel: "Confirm",
  });

  // ── Dependency Warning state (when user has active threads or broker accounts) ──
  const [dependencyWarning, setDependencyWarning] = useState<{
    open: boolean;
    user: Account | null;
    message: string;
    hasLiveThreads: boolean;
    hasBrokerAccounts: boolean;
  }>({
    open: false,
    user: null,
    message: "",
    hasLiveThreads: false,
    hasBrokerAccounts: false,
  });
  const [isForceDeleting, setIsForceDeleting] = useState(false);

  const handleForceDelete = async () => {
    if (!dependencyWarning.user) return;
    setIsForceDeleting(true);
    try {
      await accountApi.deleteAccount(dependencyWarning.user.id, true);
      notify.success("User and all associated live threads (with data/files) & broker accounts deleted");
      qc.invalidateQueries({ queryKey: ["accounts"] });
      setDependencyWarning((s) => ({ ...s, open: false }));
    } catch (err: any) {
      const msg = err?.response?.data?.errors?.[0]?.message || "Failed to force delete user";
      notify.error(msg);
    } finally {
      setIsForceDeleting(false);
    }
  };

  // ── Columns ────────────────────────────────────────────────────────────────
  const columns: EntityTableColumn<Account>[] = [
    {
      key: "user.full_name",
      header: "Name",
      sortable: true,
      cell: (acc) => acc.user.full_name,
    },
    {
      key: "user.email",
      header: "Email",
      sortable: true,
      cell: (acc) => acc.user.email,
    },
    {
      key: "user.phone",
      header: "Phone",
      cell: (acc) => acc.user.phone,
    },
    {
      key: "state",
      header: "Status",
      cell: (acc) => {
        const isActive = acc.state === "active";
        return (
          <button
            type="button"
            onClick={() =>
              setConfirmState({
                open: true,
                title: isActive ? "Deactivate user?" : "Activate user?",
                description: `Are you sure you want to ${isActive ? "deactivate" : "activate"
                  } ${acc.user.full_name}?`,
                confirmLabel: isActive ? "Deactivate" : "Activate",
                destructive: isActive,
                onConfirm: async () => {
                  await activateMutation.mutateAsync({
                    id: acc.id,
                    state: isActive ? 0 : 1,
                  });
                  setConfirmState((s) => ({ ...s, open: false }));
                },
              })
            }
            className="inline-flex cursor-pointer hover:opacity-80"
            title={isActive ? "Click to deactivate" : "Click to activate"}
          >
            <StatusBadge status={isActive ? "active" : "inactive"} />
          </button>
        );
      },
    },
  ];

  // ── Row actions ────────────────────────────────────────────────────────────
  const rowActions = [
    {
      label: "Edit",
      icon: <Edit className="h-4 w-4" />,
      onClick: (acc: Account) => {
        openEdit(acc);
      },
    },
    {
      label: (acc: Account) =>
        acc.state === "active" ? "Deactivate" : "Activate",
      icon: (acc: Account) =>
        acc.state === "active" ? (
          <UserX className="h-4 w-4" />
        ) : (
          <UserCheck className="h-4 w-4" />
        ),
      onClick: (acc: Account) => {
        const activating = acc.state !== "active";
        setConfirmState({
          open: true,
          title: activating ? "Activate user?" : "Deactivate user?",
          description: `Are you sure you want to ${activating ? "activate" : "deactivate"
            } ${acc.user.full_name}?`,
          confirmLabel: activating ? "Activate" : "Deactivate",
          destructive: !activating,
          onConfirm: async () => {
            await activateMutation.mutateAsync({
              id: acc.id,
              state: activating ? 1 : 0,
            });
            setConfirmState((s) => ({ ...s, open: false }));
          },
        });
      },
    },
    {
      label: "Delete",
      icon: <Trash2 className="h-4 w-4" />,
      destructive: true,
      onClick: (acc: Account) => {
        setConfirmState({
          open: true,
          title: "Delete user?",
          description: `Are you sure you want to delete ${acc.user.full_name}? This action cannot be undone.`,
          confirmLabel: "Delete",
          destructive: true,
          onConfirm: async () => {
            try {
              await deleteMutation.mutateAsync(acc.id);
              setConfirmState((s) => ({ ...s, open: false }));
            } catch (err: any) {
              setConfirmState((s) => ({ ...s, open: false }));
              const errors = err?.response?.data?.errors ?? [];
              const code = errors[0]?.code;
              const msg = errors[0]?.message || "";
              if (
                code === "FAQ.0.1.4.4" ||
                code === "FAQ.0.1.4.5" ||
                code === "FAQ.0.1.4.6"
              ) {
                setDependencyWarning({
                  open: true,
                  user: acc,
                  message: msg,
                  hasLiveThreads: code === "FAQ.0.1.4.4" || code === "FAQ.0.1.4.6",
                  hasBrokerAccounts: code === "FAQ.0.1.4.5" || code === "FAQ.0.1.4.6",
                });
              } else {
                notify.error(msg || "Failed to delete user.");
              }
            }
          },
        });
      },
    },
  ];

  // ── Add/Edit modal ─────────────────────────────────────────────────────────
  // Using a simple inline form (not CrudModal) since the fields differ between
  // add and edit modes (password only in add) and the payload shape is nested.
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    subscription_upto: "",
    password: "",
  });

  const openAdd = () => {
    setEditing(null);
    setFormData({ name: "", email: "", phone: "", subscription_upto: "", password: "" });
    setShowModal(true);
  };

  const openEdit = (acc: Account) => {
    setEditing(acc);
    setFormData({
      name: acc.user.full_name,
      email: acc.user.email,
      phone: acc.user.phone,
      subscription_upto: acc.subscription_upto ?? "",
      password: "",
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!formData.name || !formData.email || !formData.phone) {
      notify.error("Name, email, and phone are required.");
      return;
    }

    if (editing) {
      const payload: UpdateAccountDTO = {
        account_id: editing.id,
        user: {
          id: editing.user.id,
          full_name: formData.name,
          email: formData.email,
          phone: formData.phone,
          password: formData.password,
        },
        subscription_upto: formData.subscription_upto,
      };
      await updateMutation.mutateAsync(payload);
      setShowModal(false);
    } else {
      if (!formData.password) {
        notify.error("Password is required when adding a user.");
        return;
      }
      const payload: AddAccountDTO = {
        user: {
          full_name: formData.name,
          email: formData.email,
          phone: formData.phone,
          password: formData.password,
        },
        subscription_upto: formData.subscription_upto,
      };
      await addMutation.mutateAsync(payload);
      setShowModal(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div>
      <PageHeader
        title="User Accounts"
        description="Manage user accounts — add, edit, activate/deactivate, delete"
        actions={
          <Button onClick={openAdd} className="gap-2">
            <Plus className="h-4 w-4" />
            Add User
          </Button>
        }
      />

      <EntityTable
        columns={columns}
        data={accounts}
        isLoading={isLoading}
        rowKey="id"
        rowActions={rowActions as any}
        pagination={{
          totalItems: totalCount,
          itemsPerPage: pageSize,
          currentPage: page,
          onPageChange: setPage,
          pageSizeOptions: [5, 10, 25, 50],
          onPageSizeChange: (s) => { setPageSize(s); setPage(1); },
        }}
      />

      {/* Add/Edit Modal — inline (not CrudModal, due to nested payload + password-only-on-add) */}
      {showModal && (
        <UserModal
          open={showModal}
          onOpenChange={setShowModal}
          isEdit={!!editing}
          formData={formData}
          setFormData={setFormData}
          onSave={handleSave}
          isSaving={addMutation.isPending || updateMutation.isPending}
        />
      )}

      <ConfirmDialog
        open={confirmState.open}
        onOpenChange={(o) => setConfirmState((s) => ({ ...s, open: o }))}
        title={confirmState.title}
        description={confirmState.description}
        onConfirm={confirmState.onConfirm}
        destructive={confirmState.destructive}
        confirmLabel={confirmState.confirmLabel}
        isLoading={deleteMutation.isPending || activateMutation.isPending}
      />

      {/* Dependency Warning & Force Delete Dialog */}
      <Dialog
        open={dependencyWarning.open}
        onOpenChange={(o) => !isForceDeleting && setDependencyWarning((s) => ({ ...s, open: o }))}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <DialogTitle>User Has Active Dependencies</DialogTitle>
            </div>
            <DialogDescription className="pt-2 text-sm text-foreground">
              Cannot delete user <span className="font-semibold">{dependencyWarning.user?.user.full_name}</span> directly because active resources are currently mapped to this account:
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {dependencyWarning.hasLiveThreads && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive dark:border-destructive/40">
                <p className="font-semibold flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4" /> Active Strategy Threads Detected
                </p>
                <p className="mt-1 text-muted-foreground">
                  ⚠️ Deleting strategy threads will permanently delete all related backend strategy data, logs, and state files on disk.
                </p>
              </div>
            )}

            {dependencyWarning.hasBrokerAccounts && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-400">
                <p className="font-semibold flex items-center gap-1.5">
                  <Building2 className="h-4 w-4" /> Linked Broker Accounts Detected
                </p>
                <p className="mt-1 text-muted-foreground">
                  Broker account configurations and credentials are mapped to this user.
                </p>
              </div>
            )}

            <div className="rounded-md bg-muted p-3 text-muted-foreground space-y-1.5">
              <p className="font-medium text-foreground">Choose how to proceed:</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <span className="font-semibold text-destructive">Force Delete:</span> Force delete this user and automatically clean up all associated strategy threads (including disk files & logs) and broker accounts.
                </li>
                <li>
                  <span className="font-semibold text-foreground">Manual Cleanup:</span> Navigate to the respective pages to inspect and remove them first, then return here to delete the user.
                </li>
              </ul>
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between sm:space-x-2">
            <div className="flex flex-wrap gap-2">
              {dependencyWarning.hasLiveThreads && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDependencyWarning((s) => ({ ...s, open: false }));
                    navigate("/admin/strategy");
                  }}
                  disabled={isForceDeleting}
                  className="gap-1 text-xs"
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  Go to Strategies
                </Button>
              )}
              {dependencyWarning.hasBrokerAccounts && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDependencyWarning((s) => ({ ...s, open: false }));
                    navigate("/admin/brokers");
                  }}
                  disabled={isForceDeleting}
                  className="gap-1 text-xs"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Go to Brokers
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDependencyWarning((s) => ({ ...s, open: false }))}
                disabled={isForceDeleting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleForceDelete}
                disabled={isForceDeleting}
                className="gap-1"
              >
                {isForceDeleting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Force Delete All
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── Inline modal (nested payload shape doesn't fit CrudModal/DynamicForm) ─────

interface UserModalProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  isEdit: boolean;
  formData: typeof formData;
  setFormData: React.Dispatch<React.SetStateAction<typeof formData>>;
  onSave: () => void;
  isSaving: boolean;
}

function UserModal({
  open,
  onOpenChange,
  isEdit,
  formData,
  setFormData,
  onSave,
  isSaving,
}: UserModalProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !isSaving && onOpenChange(o)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Update User" : "Add User"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) =>
                  setFormData((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Email *</Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData((f) => ({ ...f, email: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>Phone *</Label>
              <Input
                value={formData.phone}
                onChange={(e) =>
                  setFormData((f) => ({ ...f, phone: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Subscription Upto</Label>
              <Input
                type="date"
                value={formData.subscription_upto}
                onChange={(e) =>
                  setFormData((f) => ({
                    ...f,
                    subscription_upto: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          {!isEdit && (
            <div className="space-y-1">
              <Label>Password *</Label>
              <Input
                type="password"
                value={formData.password}
                onChange={(e) =>
                  setFormData((f) => ({ ...f, password: e.target.value }))
                }
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button onClick={onSave} disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEdit ? "Update" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
