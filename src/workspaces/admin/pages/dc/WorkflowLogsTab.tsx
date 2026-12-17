import { useState, useMemo } from "react";
import { useMutation } from "@tanstack/react-query";
import { Eye, FileX, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { notify } from "@/workspaces/shared";
import { dataCollectionApi, DcLogsResponse } from "@/services/api/data-collection.api";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

interface WorkflowLogsTabProps {
  logsData?: DcLogsResponse;
  selectedFile: string;
  onSelectFile: (file: string) => void;
  onRefresh: () => void;
}

export function WorkflowLogsTab({ logsData, selectedFile, onSelectFile, onRefresh }: WorkflowLogsTabProps) {
  const [sourceFilter, setSourceFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const deleteAllArchivedLogs = useMutation({
    mutationFn: () => dataCollectionApi.deleteArchivedLogs(),
    onSuccess: (res) => {
      notify.success(`Deleted ${res.deleted_files.length} log file(s), freed ${res.freed_human}`);
      onRefresh();
    },
    onError: (e: any) => notify.error(e?.response?.data?.errors?.[0]?.message || e?.message || "Failed to delete logs"),
  });

  const deleteLogsForDate = useMutation({
    mutationFn: (dt: string) => dataCollectionApi.deleteArchivedLogs([dt]),
    onSuccess: (res) => {
      notify.success(`Deleted ${res.deleted_files.length} log file(s), freed ${res.freed_human}`);
      onRefresh();
    },
    onError: (e: any) => notify.error(e?.response?.data?.errors?.[0]?.message || e?.message || "Failed to delete log"),
  });

  const sources = useMemo(() => {
    const s = new Set((logsData?.events ?? []).map((e) => e.source));
    return ["all", ...Array.from(s)];
  }, [logsData]);

  const filteredEvents = useMemo(() => {
    return (logsData?.events ?? []).filter((ev) => {
      if (sourceFilter !== "all" && ev.source !== sourceFilter) return false;
      if (levelFilter === "errors" && ev.level !== "ERROR" && ev.level !== "CRITICAL" && ev.level !== "WARNING") {
        return false;
      }
      return true;
    });
  }, [logsData, sourceFilter, levelFilter]);

  const deletableCount = (logsData?.files ?? []).filter((f) => f.deletable).length;

  return (
    <div className="flex flex-col gap-4">
      {/* ── Filters & Actions ───────────────────────────────────────────── */}
      <div className="rounded-md border bg-muted/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger className="w-44 h-8 text-xs">
              <SelectValue placeholder="Source" />
            </SelectTrigger>
            <SelectContent>
              {sources.map((src) => (
                <SelectItem key={src} value={src}>{src === "all" ? "All Sources" : src}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={levelFilter} onValueChange={setLevelFilter}>
            <SelectTrigger className="w-40 h-8 text-xs">
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Levels</SelectItem>
              <SelectItem value="errors">Warnings & Errors</SelectItem>
            </SelectContent>
          </Select>
          <Badge variant="secondary">{filteredEvents.length} events</Badge>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="destructive"
            className="h-8 gap-1"
            disabled={deletableCount === 0 || deleteAllArchivedLogs.isPending}
            onClick={() => setConfirmDeleteAll(true)}
          >
            <FileX className="h-3.5 w-3.5" />
            Delete Archived Logs ({deletableCount})
          </Button>
          <Button size="sm" variant="outline" className="h-8 gap-1" onClick={onRefresh}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {/* ── High-Level Events Timeline ──────────────────────────────────── */}
      <div className="rounded-md border">
        <div className="px-3 py-2 border-b text-xs font-semibold">High-Level Workflow Events</div>
        <div className="max-h-64 overflow-y-auto divide-y">
          {filteredEvents.length === 0 ? (
            <div className="p-4 text-xs text-muted-foreground text-center">No workflow events found.</div>
          ) : (
            filteredEvents.map((ev, idx) => (
              <div key={idx} className="px-3 py-1.5 text-xs flex items-start gap-2">
                <span className="font-mono text-muted-foreground shrink-0 w-36">{ev.timestamp || "—"}</span>
                <Badge
                  variant={ev.level === "ERROR" || ev.level === "CRITICAL" ? "destructive" : "outline"}
                  className="shrink-0 text-[10px]"
                >
                  {ev.source}
                </Badge>
                <span className="break-all">{ev.message}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Log Files + Raw Tail Viewer ─────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-md border">
          <div className="px-3 py-2 border-b text-xs font-semibold">Log Files ({logsData?.files?.length ?? 0})</div>
          <div className="max-h-64 overflow-y-auto divide-y">
            {(logsData?.files ?? []).map((f) => (
              <div key={f.rel_path} className="px-3 py-1.5 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono truncate">{f.rel_path}</div>
                  <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                    <span>{f.size_human}</span>
                    {f.date && <span>{f.date}</span>}
                    {f.archived && <Badge className="h-4 text-[10px] bg-emerald-600 text-white">Archived</Badge>}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onSelectFile(f.rel_path)} title="View tail">
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                  {f.deletable && f.date && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      title={`Delete archived logs for ${f.date}`}
                      onClick={() => deleteLogsForDate.mutate(f.date!)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-md border flex flex-col">
          <div className="px-3 py-2 border-b text-xs font-semibold truncate">
            Log Tail: {selectedFile || "Select a file to inspect"}
          </div>
          <pre className="p-3 text-[11px] font-mono bg-muted/20 max-h-64 overflow-auto whitespace-pre-wrap flex-1">
            {logsData?.tail?.length ? logsData.tail.join("\n") : "Click the eye icon on any log file to view its latest lines."}
          </pre>
        </div>
      </div>

      <ConfirmActionDialog
        open={confirmDeleteAll}
        onOpenChange={setConfirmDeleteAll}
        title="Delete All Archived Logs?"
        description={`This will delete ${deletableCount} log file(s) belonging to dates already archived in archive_state.json (excluding today's logs).`}
        onConfirm={() => deleteAllArchivedLogs.mutate()}
      />
    </div>
  );
}
