/**
 * DataCollectionPage — admin market data collection, queue, archive, masters & log management.
 */

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  Play,
  Square,
  RefreshCw,
  Save,
  Archive,
  SplitSquareHorizontal,
  ShieldCheck,
  Database,
  HardDrive,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateRangePicker, notify } from "@/workspaces/shared";
import { dataCollectionApi } from "@/services/api/data-collection.api";
import { configApi } from "@/services/api/config.api";
import { QueueArchiveTab } from "./dc/QueueArchiveTab";
import { WorkflowLogsTab } from "./dc/WorkflowLogsTab";

export function DataCollectionPage() {
  const queryClient = useQueryClient();
  const today = format(new Date(), "yyyyMMdd");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [feedToken, setFeedToken] = useState("");
  const [statusRows, setStatusRows] = useState<any[]>([]);
  const [tokenValidState, setTokenValidState] = useState<{ valid: boolean; message: string } | null>(null);
  const [autoPoll, setAutoPoll] = useState(false);
  const [selectedLogFile, setSelectedLogFile] = useState("");

  const dateStr = selectedDate ? format(selectedDate, "yyyyMMdd") : today;
  const isoDateStr = selectedDate ? format(selectedDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd");

  // ── Queries ────────────────────────────────────────────────────────────────
  const { data: categoriesData, isLoading: catLoading } = useQuery({
    queryKey: ["dc-categories"],
    queryFn: dataCollectionApi.getCategories,
    select: (data) => {
      const cats = [{ index: "11", display_name: "All" }];
      (data.categories ?? []).forEach((c: any) => cats.push({ index: String(c.index), display_name: c.display_name }));
      return cats;
    },
  });

  const categories = categoriesData ?? [{ index: "11", display_name: "All" }];

  useEffect(() => {
    if (!selectedCategory && categories.length > 0) {
      setSelectedCategory(String(categories[0].index));
    }
  }, [selectedCategory, categories]);

  const { data: tokenData } = useQuery({
    queryKey: ["dc-token"],
    queryFn: () => configApi.getConfigData("dc_token"),
  });

  useEffect(() => {
    const token = (tokenData as any)?.cds?.[0]?.dc_token;
    if (token) setFeedToken(token);
  }, [tokenData]);

  const { data: storageData } = useQuery({
    queryKey: ["dc-storage"],
    queryFn: dataCollectionApi.getStorageStats,
    retry: false,
    refetchInterval: (query) => (query.state.data?.calculating ? 3000 : false),
  });

  const { data: mastersData } = useQuery({
    queryKey: ["dc-masters"],
    queryFn: dataCollectionApi.getMastersStatus,
  });

  const { data: qdData } = useQuery({
    queryKey: ["dc-qd"],
    queryFn: dataCollectionApi.getQdDates,
  });

  const { data: archiveStateData } = useQuery({
    queryKey: ["dc-archive-state"],
    queryFn: dataCollectionApi.getArchiveState,
    retry: false,
  });

  const { data: logsData } = useQuery({
    queryKey: ["dc-logs", selectedLogFile],
    queryFn: () => dataCollectionApi.getWorkflowLogs({ log_file: selectedLogFile || undefined, limit: 200, tail: 250 }),
  });

  const { data: liveRunStatus } = useQuery({
    queryKey: ["dc-run-status-poll"],
    queryFn: dataCollectionApi.checkDataRunStatus,
    refetchInterval: autoPoll ? 5000 : false,
  });

  const { data: liveArchiveStatus } = useQuery({
    queryKey: ["dc-archive-status-poll"],
    queryFn: dataCollectionApi.archieveDataRunStatus,
    refetchInterval: autoPoll ? 5000 : false,
  });

  const refreshManagementData = () => {
    queryClient.invalidateQueries({ queryKey: ["dc-storage"] });
    queryClient.invalidateQueries({ queryKey: ["dc-masters"] });
    queryClient.invalidateQueries({ queryKey: ["dc-qd"] });
    queryClient.invalidateQueries({ queryKey: ["dc-archive-state"] });
    queryClient.invalidateQueries({ queryKey: ["dc-logs"] });
  };

  // ── Mutations ─────────────────────────────────────────────────────────────
  const saveToken = useMutation({
    mutationFn: () => configApi.updateCDatas([{ key: "dc_token", value: feedToken }]),
    onSuccess: () => {
      setTokenValidState(null);
      notify.success("Token Updated Successfully");
    },
  });

  const validateToken = useMutation({
    mutationFn: () => dataCollectionApi.validateToken(feedToken, isoDateStr),
    onSuccess: (res) => {
      setTokenValidState({ valid: res.valid, message: res.message });
      res.valid ? notify.success("Token is valid") : notify.error(`Token invalid (${res.status_code})`);
    },
    onError: (e: any) => notify.error(e?.message || "Token validation failed"),
  });

  const generateMasters = useMutation({
    mutationFn: dataCollectionApi.generateMasters,
    onSuccess: (res) => {
      notify.success(`Masters regenerated (${res.masters.row_count} rows)`);
      queryClient.invalidateQueries({ queryKey: ["dc-masters"] });
    },
    onError: (e: any) => notify.error(e?.response?.data?.errors?.[0]?.message || e?.message || "Masters generation failed"),
  });

  const runData = useMutation({
    mutationFn: () => dataCollectionApi.runData(isoDateStr, selectedCategory),
    onSuccess: () => {
      notify.success("Data collection started");
      queryClient.invalidateQueries({ queryKey: ["dc-run-status-poll"] });
    },
  });

  const stopData = useMutation({
    mutationFn: dataCollectionApi.stopData,
    onSuccess: () => {
      notify.success("Data collection stopped");
      queryClient.invalidateQueries({ queryKey: ["dc-run-status-poll"] });
    },
  });

  const checkStatus = useMutation({
    mutationFn: () => dataCollectionApi.checkDataRunStatus(),
    onSuccess: (data: any) => notify.info(`Status: ${data?.status ?? "—"}`),
  });

  const checkDataStatus = useMutation({
    mutationFn: () => dataCollectionApi.checkDataStatus(isoDateStr, selectedCategory),
    onSuccess: (data: any) => {
      const result = data?.result?.data ?? {};
      const rows = Object.keys(result).map((key) => ({
        category: key.toUpperCase(),
        m_count: result[key]?.["1m"] ?? "NA",
        d_count: result[key]?.["1d"] ?? "NA",
      }));
      setStatusRows(rows);
    },
  });

  const splitCategory = useMutation({
    mutationFn: () => dataCollectionApi.splitCategories(isoDateStr),
    onSuccess: (data: any) => {
      const ok = (data?.result?.status ?? "").toLowerCase() === "ok";
      ok ? notify.success("Split successful") : notify.error("Split failed");
      refreshManagementData();
    },
  });

  const archiveData = useMutation({
    mutationFn: () => dataCollectionApi.archieveData(isoDateStr),
    onSuccess: () => {
      notify.success("Archive started");
      queryClient.invalidateQueries({ queryKey: ["dc-archive-status-poll"] });
    },
  });

  const stopArchive = useMutation({
    mutationFn: dataCollectionApi.stopArchieveData,
    onSuccess: (data: any) => notify.info(`Result: ${data?.result ?? "—"}`),
  });

  const checkArchiveStatus = useMutation({
    mutationFn: dataCollectionApi.archieveDataRunStatus,
    onSuccess: (data: any) => notify.info(`Archive Status: ${data?.status ?? "—"}`),
  });

  const anyPending =
    runData.isPending || stopData.isPending || checkStatus.isPending ||
    checkDataStatus.isPending || splitCategory.isPending ||
    archiveData.isPending || stopArchive.isPending || checkArchiveStatus.isPending;

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* ── Top Summary Strip: Storage, Inode, Masters, Live Poll ──────── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-md border bg-muted/30 px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Database className="h-4 w-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground">Data Folder Size</div>
              <div className="text-sm font-semibold">{storageData?.total_data_human ?? "—"}</div>
              <div className="text-[10px] text-muted-foreground truncate">
                {storageData?.calculated_at ? `Calculated: ${storageData.calculated_at}` : "Hourly scan pending"}
              </div>
            </div>
          </div>
          <span className="text-[11px] text-muted-foreground shrink-0">{storageData?.total_date_dirs ?? 0} dates</span>
        </div>

        <div className="rounded-md border bg-muted/30 px-3 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-muted-foreground" />
            <div>
              <div className="text-[11px] text-muted-foreground">Disk / Inode Usage</div>
              <div className="text-sm font-semibold">
                {storageData?.disk?.used_percent ?? "—"}% / {storageData?.inode?.used_percent ?? "—"}%
              </div>
            </div>
          </div>
          <span className="text-[11px] text-muted-foreground">{storageData?.disk?.free_human ?? ""} free</span>
        </div>

        <div className="rounded-md border bg-muted/30 px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="h-4 w-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] text-muted-foreground">Instruments Master</div>
              <div className="text-xs font-semibold truncate">
                {mastersData?.exists ? `${mastersData.row_count} rows (${mastersData.size_human})` : "Missing"}
              </div>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs shrink-0 gap-1"
            disabled={generateMasters.isPending}
            onClick={() => generateMasters.mutate()}
          >
            {generateMasters.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            Force Gen
          </Button>
        </div>

        <div className="rounded-md border bg-muted/30 px-3 py-2 flex items-center justify-between">
          <div className="flex flex-col gap-0.5">
            <div className="text-[11px] text-muted-foreground">Live Status</div>
            <div className="flex items-center gap-1.5">
              <Badge variant={liveRunStatus?.status === "running" ? "default" : "secondary"} className="text-[10px]">
                DC: {liveRunStatus?.status ?? "—"}
              </Badge>
              <Badge variant={liveArchiveStatus?.status === "running" ? "default" : "secondary"} className="text-[10px]">
                Arch: {liveArchiveStatus?.status ?? "—"}
              </Badge>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">5s</span>
            <Switch checked={autoPoll} onCheckedChange={setAutoPoll} />
          </div>
        </div>
      </div>

      {/* ── Feed Token Bar ──────────────────────────────────────────────── */}
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <label className="text-xs font-medium text-muted-foreground">Feed Token</label>
            {tokenValidState && (
              <Badge variant={tokenValidState.valid ? "default" : "destructive"} className="h-4 text-[10px]">
                {tokenValidState.valid ? "Valid" : "Invalid"}
              </Badge>
            )}
          </div>
          <Input
            value={feedToken}
            onChange={(e) => {
              setFeedToken(e.target.value);
              setTokenValidState(null);
            }}
            placeholder="Enter feed token"
            className="h-8"
          />
        </div>
        <Button size="sm" onClick={() => saveToken.mutate()} disabled={saveToken.isPending} className="gap-1 h-8">
          {saveToken.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
          Save
        </Button>
        <Button size="sm" variant="outline" onClick={() => validateToken.mutate()} disabled={validateToken.isPending || !feedToken} className="gap-1 h-8">
          {validateToken.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />}
          Validate
        </Button>
      </div>

      {/* ── Tabs ────────────────────────────────────────────────────────── */}
      <Tabs defaultValue="collection" className="flex flex-col gap-3 flex-1 min-h-0">
        <TabsList className="w-fit">
          <TabsTrigger value="collection">Collection & Status</TabsTrigger>
          <TabsTrigger value="queue-archive">Queue & Archive ({qdData?.dates?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="logs">Workflow Events & Logs</TabsTrigger>
        </TabsList>

        <TabsContent value="collection" className="flex flex-col gap-3 mt-0">
          {/* Date + Category */}
          <div className="rounded-md border bg-muted/30 px-3 pt-3 pb-2 flex items-end gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Date</label>
              <DateRangePicker value={selectedDate} onChange={setSelectedDate} dateFormat="yyyy-MM-dd" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
              {catLoading ? (
                <div className="h-9 w-32 bg-muted rounded animate-pulse" />
              ) : (
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger className="w-32 h-9">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c: any) => (
                      <SelectItem key={c.index} value={String(c.index)}>{c.display_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="rounded-md border bg-muted/30 px-3 py-2 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => runData.mutate()} disabled={anyPending} className="gap-1 h-9">
              {runData.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
              Run
            </Button>
            <Button size="sm" variant="outline" onClick={() => stopData.mutate()} disabled={anyPending} className="gap-1 h-9">
              <Square className="h-3 w-3" />
              Stop
            </Button>
            <Button size="sm" variant="outline" onClick={() => checkStatus.mutate()} disabled={anyPending} className="gap-1 h-9">
              {checkStatus.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              Run Status
            </Button>
            <Button size="sm" variant="secondary" onClick={() => checkDataStatus.mutate()} disabled={anyPending} className="gap-1 h-9">
              {checkDataStatus.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              Check Data
            </Button>
            <Button size="sm" variant="outline" onClick={() => splitCategory.mutate()} disabled={anyPending} className="gap-1 h-9">
              {splitCategory.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <SplitSquareHorizontal className="h-3 w-3" />}
              Split
            </Button>

            <div className="h-6 w-px bg-border mx-1" />

            <Button size="sm" variant="outline" onClick={() => archiveData.mutate()} disabled={anyPending} className="gap-1 h-9">
              {archiveData.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Archive className="h-3 w-3" />}
              Archive
            </Button>
            <Button size="sm" variant="outline" onClick={() => stopArchive.mutate()} disabled={anyPending} className="gap-1 h-9">
              <Square className="h-3 w-3" />
              Stop Archive
            </Button>
            <Button size="sm" variant="outline" onClick={() => checkArchiveStatus.mutate()} disabled={anyPending} className="gap-1 h-9">
              {checkArchiveStatus.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              Archive Status
            </Button>
          </div>

          {/* Data Status Cards */}
          <div className="rounded-md border flex flex-col min-h-0">
            <div className="px-4 py-2 border-b flex items-center justify-between shrink-0">
              <span className="text-sm font-medium">Data Status</span>
              {statusRows.length > 0 && (
                <span className="text-xs text-muted-foreground">{statusRows.length} categories</span>
              )}
            </div>

            {statusRows.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground text-sm">
                Click "Check Data" to load results.
              </div>
            ) : (
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                {statusRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-md border bg-muted/40 px-3 py-2 flex flex-col gap-1"
                  >
                    <span className="text-xs font-semibold text-foreground truncate">{row.category}</span>
                    <div className="flex justify-between items-center text-xs text-muted-foreground">
                      <span>1m</span>
                      <span className="font-medium text-foreground">{row.m_count}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs text-muted-foreground">
                      <span>1D</span>
                      <span className="font-medium text-foreground">{row.d_count}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="queue-archive" className="mt-0">
          <QueueArchiveTab
            qdDates={qdData?.dates ?? []}
            archiveState={archiveStateData}
            storage={storageData}
            onRefreshAll={refreshManagementData}
          />
        </TabsContent>

        <TabsContent value="logs" className="mt-0">
          <WorkflowLogsTab
            logsData={logsData}
            selectedFile={selectedLogFile}
            onSelectFile={setSelectedLogFile}
            onRefresh={() => queryClient.invalidateQueries({ queryKey: ["dc-logs"] })}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
