import { useState, useMemo } from "react";
import { useMutation } from "@tanstack/react-query";
import { Archive, Edit2, FileX, Loader2, Plus, RefreshCw, Save, Trash2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { notify } from "@/workspaces/shared";
import {
  dataCollectionApi,
  DcArchiveStateResponse,
  DcDateStorageRow,
  DcStorageStatsResponse,
} from "@/services/api/data-collection.api";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

interface QueueArchiveTabProps {
  qdDates: string[];
  archiveState?: DcArchiveStateResponse;
  storage?: DcStorageStatsResponse;
  onRefreshAll: () => void;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatError(err: any, fallback: string) {
  return err?.response?.data?.errors?.[0]?.message || err?.message || fallback;
}

export function QueueArchiveTab({ qdDates, archiveState, storage, onRefreshAll }: QueueArchiveTabProps) {
  const [newQdDate, setNewQdDate] = useState("");
  const [editingQd, setEditingQd] = useState<{ original: string; value: string } | null>(null);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);

  const [cutoffInput, setCutoffInput] = useState("");
  const [lastSatInput, setLastSatInput] = useState("");
  const [metaLoaded, setMetaLoaded] = useState(false);

  const [stateDialog, setStateDialog] = useState<{
    open: boolean;
    oldDate?: string;
    date: string;
    archived_at: string;
    status: string;
    zip_path: string;
  }>({ open: false, date: "", archived_at: "", status: "", zip_path: "" });

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => { } });

  if (archiveState && !metaLoaded) {
    setCutoffInput(archiveState.cutoff ?? "");
    setLastSatInput(archiveState.last_saturday ?? "");
    setMetaLoaded(true);
  }

  const unifiedRows = useMemo<DcDateStorageRow[]>(() => {
    const byDate = new Map<string, DcDateStorageRow>();
    (storage?.dates ?? []).forEach((r) => byDate.set(r.date, r));
    Object.entries(archiveState?.archived ?? {}).forEach(([dt, info]) => {
      if (!byDate.has(dt)) {
        byDate.set(dt, {
          date: dt,
          folder: dt.replace(/-/g, ""),
          data_dir_exists: Boolean(info.data_dir_exists),
          size_bytes: info.data_size_bytes ?? 0,
          size_human: info.data_size_human ?? "0 B",
          file_count: 0,
          in_qd: qdDates.includes(dt),
          archived: true,
          archived_at: info.archived_at ?? null,
          zip_path: info.zip_path ?? "",
          zip_exists: Boolean(info.zip_exists),
          zip_size_bytes: info.zip_size_bytes ?? 0,
          zip_size_human: info.zip_size_human ?? "0 B",
        });
      }
    });
    return Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [storage, archiveState, qdDates]);

  const rowMap = useMemo(() => new Map(unifiedRows.map((r) => [r.date, r])), [unifiedRows]);

  const qdMutation = useMutation({
    mutationFn: dataCollectionApi.updateQdDates,
    onSuccess: () => {
      notify.success("Queue dates updated");
      setNewQdDate("");
      setEditingQd(null);
      onRefreshAll();
    },
    onError: (e: any) => notify.error(formatError(e, "Failed to update queue dates")),
  });

  const archiveStateMutation = useMutation({
    mutationFn: dataCollectionApi.updateArchiveState,
    onSuccess: () => {
      notify.success("Archive state updated");
      setStateDialog((s) => ({ ...s, open: false }));
      onRefreshAll();
    },
    onError: (e: any) => notify.error(formatError(e, "Failed to update archive state")),
  });

  const archiveDatesMutation = useMutation({
    mutationFn: (dates: string[]) => dataCollectionApi.archiveDates(dates, true),
    onSuccess: (res) => {
      notify.success(`Archive started for ${res.dates.length} date(s)`);
      setSelectedDates([]);
      onRefreshAll();
    },
    onError: (e: any) => notify.error(formatError(e, "Failed to start archive")),
  });

  const deleteDataMutation = useMutation({
    mutationFn: (dates: string[]) => dataCollectionApi.deleteArchivedData(dates),
    onSuccess: (res) => {
      notify.success(`Deleted ${res.deleted.length} date(s), freed ${res.freed_human}`);
      setSelectedDates([]);
      onRefreshAll();
    },
    onError: (e: any) => notify.error(formatError(e, "Cannot delete unarchived data")),
  });

  const deleteLogsMutation = useMutation({
    mutationFn: (dates: string[]) => dataCollectionApi.deleteArchivedLogs(dates),
    onSuccess: (res) => {
      notify.success(`Deleted ${res.deleted_files.length} log file(s), freed ${res.freed_human}`);
      onRefreshAll();
    },
    onError: (e: any) => notify.error(formatError(e, "Failed to delete logs")),
  });

  const selectedRows = selectedDates.map((d) => rowMap.get(d)).filter(Boolean) as DcDateStorageRow[];
  const allSelectedArchived = selectedRows.length > 0 && selectedRows.every((r) => r.archived && r.zip_exists && r.data_dir_exists);
  const allSelectedArchivedForLogs = selectedRows.length > 0 && selectedRows.every((r) => r.archived);
  const selectedTotalSize = selectedRows.reduce((acc, r) => acc + r.size_bytes, 0);

  const toggleSelectAll = (checked: boolean) => {
    setSelectedDates(checked ? unifiedRows.map((r) => r.date) : []);
  };

  const toggleDate = (dt: string, checked: boolean) => {
    setSelectedDates((prev) => (checked ? [...new Set([...prev, dt])] : prev.filter((x) => x !== dt)));
  };

  const openAddState = () => {
    setStateDialog({
      open: true,
      date: "",
      archived_at: "",
      status: "archived",
      zip_path: "",
    });
  };

  const openEditState = (row: DcDateStorageRow) => {
    const entry = archiveState?.archived?.[row.date];
    setStateDialog({
      open: true,
      oldDate: row.date,
      date: row.date,
      archived_at: entry?.archived_at ?? row.archived_at ?? "",
      status: entry?.status ?? (row.archived ? "archived" : "pending"),
      zip_path: entry?.zip_path ?? row.zip_path ?? "",
    });
  };

  const handleSaveStateDialog = () => {
    if (!DATE_RE.test(stateDialog.date.trim())) {
      notify.error("Enter date as YYYY-MM-DD");
      return;
    }
    archiveStateMutation.mutate({
      op: "upsert",
      old_date: stateDialog.oldDate,
      date: stateDialog.date.trim(),
      archived_at: stateDialog.archived_at.trim() || undefined,
      status: stateDialog.status.trim() || undefined,
      zip_path: stateDialog.zip_path.trim() || undefined,
    });
  };

  const busy =
    qdMutation.isPending ||
    archiveStateMutation.isPending ||
    archiveDatesMutation.isPending ||
    deleteDataMutation.isPending ||
    deleteLogsMutation.isPending;

  return (
    <div className="flex flex-col gap-4 min-h-0">
      {/* ── Queue Dates (qd.txt) + Archive Metadata ─────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-md border p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Queue Dates (qd.txt)</span>
            <Badge variant="secondary">{qdDates.length} queued</Badge>
          </div>
          <div className="flex gap-2">
            <Input
              value={newQdDate}
              onChange={(e) => setNewQdDate(e.target.value)}
              placeholder="YYYY-MM-DD"
              className="h-8"
            />
            <Button
              size="sm"
              className="h-8 gap-1"
              disabled={busy || !DATE_RE.test(newQdDate.trim())}
              onClick={() => qdMutation.mutate({ op: "add", date: newQdDate.trim() })}
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          </div>
          <div className="max-h-40 overflow-y-auto flex flex-col gap-1">
            {qdDates.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">Queue is empty.</p>
            ) : (
              qdDates.map((dt) => (
                <div key={dt} className="flex items-center justify-between rounded border px-2 py-1 text-xs">
                  {editingQd?.original === dt ? (
                    <div className="flex items-center gap-1 flex-1 mr-2">
                      <Input
                        value={editingQd.value}
                        onChange={(e) => setEditingQd({ original: dt, value: e.target.value })}
                        className="h-6 text-xs"
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        disabled={!DATE_RE.test(editingQd.value.trim()) || busy}
                        onClick={() => qdMutation.mutate({ op: "edit", old_date: dt, new_date: editingQd.value.trim() })}
                      >
                        <Check className="h-3.5 w-3.5 text-green-600" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setEditingQd(null)}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <span className="font-mono">{dt}</span>
                  )}
                  {editingQd?.original !== dt && (
                    <div className="flex items-center gap-1">
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setEditingQd({ original: dt, value: dt })}>
                        <Edit2 className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-destructive"
                        disabled={busy}
                        onClick={() => qdMutation.mutate({ op: "delete", date: dt })}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Archive State Metadata */}
        <div className="rounded-md border p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Archive Cutoff & State Metadata</span>
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={openAddState}>
              <Plus className="h-3 w-3" /> Add State Entry
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground">Cutoff Date (YYYY-MM-DD)</label>
              <Input value={cutoffInput} onChange={(e) => setCutoffInput(e.target.value)} placeholder="YYYY-MM-DD" className="h-8 mt-0.5" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Last Saturday (YYYY-MM-DD)</label>
              <Input value={lastSatInput} onChange={(e) => setLastSatInput(e.target.value)} placeholder="YYYY-MM-DD" className="h-8 mt-0.5" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-muted-foreground">
              Last Inode Alert: {archiveState?.last_inode_alert ?? "None"}
            </span>
            <Button
              size="sm"
              className="h-8 gap-1"
              disabled={busy}
              onClick={() =>
                archiveStateMutation.mutate({
                  op: "meta",
                  cutoff: cutoffInput.trim() || null,
                  last_saturday: lastSatInput.trim() || null,
                })
              }
            >
              <Save className="h-3.5 w-3.5" /> Save Metadata
            </Button>
          </div>
        </div>
      </div>

      {/* ── Bulk Actions Bar for Dates & Archive State ──────────────────── */}
      <div className="rounded-md border bg-muted/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium">{selectedDates.length} selected</span>
          {selectedDates.length > 0 && (
            <span className="text-muted-foreground">
              ({(selectedTotalSize / (1024 * 1024)).toFixed(2)} MB in data dir)
            </span>
          )}
          <span className="text-muted-foreground">
            • Storage calculated: {storage?.calculated_at ?? "Pending"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1"
            disabled={busy || selectedDates.length === 0}
            onClick={() => archiveDatesMutation.mutate(selectedDates)}
          >
            {archiveDatesMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
            Archive Selected ({selectedDates.length})
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="h-8 gap-1"
            disabled={busy || !allSelectedArchived}
            title={!allSelectedArchived ? "Only already-archived dates with a verified zip can be deleted" : ""}
            onClick={() =>
              setConfirmState({
                open: true,
                title: "Delete Archived Date Data?",
                description: `Delete raw data folders for ${selectedDates.length} already-archived date(s):\n${selectedDates.join(", ")}\n\nTotal to free: ${(selectedTotalSize / (1024 * 1024)).toFixed(2)} MB. Backup zips remain intact.`,
                onConfirm: () => deleteDataMutation.mutate(selectedDates),
              })
            }
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Archived Data
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1"
            disabled={busy || !allSelectedArchivedForLogs}
            title={!allSelectedArchivedForLogs ? "Logs can only be deleted for archived dates" : ""}
            onClick={() =>
              setConfirmState({
                open: true,
                title: "Delete Logs for Archived Dates?",
                description: `Delete DC logs for archived date(s):\n${selectedDates.join(", ")}`,
                onConfirm: () => deleteLogsMutation.mutate(selectedDates),
              })
            }
          >
            <FileX className="h-3.5 w-3.5" />
            Delete Archived Logs
          </Button>
          <Button size="sm" variant="ghost" className="h-8 gap-1" onClick={onRefreshAll}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {/* ── Unified Dates & Archive Table ───────────────────────────────── */}
      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/50 border-b text-left">
            <tr>
              <th className="p-2 w-8">
                <Checkbox
                  checked={unifiedRows.length > 0 && selectedDates.length === unifiedRows.length}
                  onCheckedChange={(v) => toggleSelectAll(Boolean(v))}
                />
              </th>
              <th className="p-2">Date</th>
              <th className="p-2">Lifecycle</th>
              <th className="p-2">Data Size</th>
              <th className="p-2">Zip</th>
              <th className="p-2">Archived At</th>
              <th className="p-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {unifiedRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-muted-foreground">
                  No date directories or archive entries found.
                </td>
              </tr>
            ) : (
              unifiedRows.map((row) => {
                const entry = archiveState?.archived?.[row.date];
                return (
                  <tr key={row.date} className="border-b last:border-b-0 hover:bg-muted/20">
                    <td className="p-2">
                      <Checkbox
                        checked={selectedDates.includes(row.date)}
                        onCheckedChange={(v) => toggleDate(row.date, Boolean(v))}
                      />
                    </td>
                    <td className="p-2 font-mono font-medium">{row.date}</td>
                    <td className="p-2">
                      <div className="flex flex-wrap gap-1">
                        {row.in_qd && <Badge variant="secondary">Queued</Badge>}
                        {row.data_dir_exists ? (
                          <Badge variant="outline">Collected</Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">Cleaned Up</Badge>
                        )}
                        {row.archived ? (
                          <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                            {entry?.status || "Archived"}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-amber-600 border-amber-500">Unarchived</Badge>
                        )}
                      </div>
                    </td>
                    <td className="p-2 font-mono">{row.data_dir_exists ? `${row.size_human} (${row.file_count} files)` : "—"}</td>
                    <td className="p-2 font-mono">
                      {row.zip_exists ? (
                        <span className="text-emerald-600">{row.zip_size_human}</span>
                      ) : row.archived ? (
                        <span className="text-destructive">Missing zip</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-2 text-muted-foreground">{row.archived_at ?? "—"}</td>
                    <td className="p-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        {row.data_dir_exists && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Archive this date"
                            disabled={busy}
                            onClick={() => archiveDatesMutation.mutate([row.date])}
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          title="Edit archive state entry"
                          onClick={() => openEditState(row)}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        {row.archived && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            title="Remove from archive_state.json"
                            disabled={busy}
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: "Remove Archive State Entry?",
                                description: `Remove ${row.date} from archive_state.json? (Does not delete any files on disk.)`,
                                onConfirm: () => archiveStateMutation.mutate({ op: "delete", date: row.date }),
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Add / Edit Archive State Dialog ─────────────────────────────── */}
      <Dialog open={stateDialog.open} onOpenChange={(o) => setStateDialog((s) => ({ ...s, open: o }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{stateDialog.oldDate ? `Edit Archive State (${stateDialog.oldDate})` : "Add Archive State Entry"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div>
              <label className="text-xs font-medium">Date (YYYY-MM-DD)</label>
              <Input
                value={stateDialog.date}
                onChange={(e) => setStateDialog((s) => ({ ...s, date: e.target.value }))}
                placeholder="2026-12-15"
              />
            </div>
            <div>
              <label className="text-xs font-medium">Status</label>
              <Input
                value={stateDialog.status}
                onChange={(e) => setStateDialog((s) => ({ ...s, status: e.target.value }))}
                placeholder="archived"
              />
            </div>
            <div>
              <label className="text-xs font-medium">Archived At</label>
              <Input
                value={stateDialog.archived_at}
                onChange={(e) => setStateDialog((s) => ({ ...s, archived_at: e.target.value }))}
                placeholder="2026-12-15 09:00:00 (leave blank for now)"
              />
            </div>
            <div>
              <label className="text-xs font-medium">Zip Path</label>
              <Input
                value={stateDialog.zip_path}
                onChange={(e) => setStateDialog((s) => ({ ...s, zip_path: e.target.value }))}
                placeholder="/opt/data_collection/archive_backup/20261215.zip"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStateDialog((s) => ({ ...s, open: false }))}>Cancel</Button>
            <Button onClick={handleSaveStateDialog} disabled={archiveStateMutation.isPending}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={confirmState.open}
        onOpenChange={(open) => setConfirmState((s) => ({ ...s, open }))}
        title={confirmState.title}
        description={confirmState.description}
        onConfirm={confirmState.onConfirm}
      />
    </div>
  );
}
