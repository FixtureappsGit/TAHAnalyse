/**
 * FeedRecorderPage — strategy-aware live market tick scheduling, logs, and offline replay datasets.
 */

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  Database,
  FileText,
  FolderArchive,
  Play,
  Radio,
  RefreshCw,
  ScrollText,
  Sparkles,
  Square,
  Trash2,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  FeedRecordingRun,
  feedRecorderApi,
} from "@/services/api/feed-recorder.api";
import { notify } from "@/workspaces/shared";
import { ConfirmActionDialog } from "./dc/ConfirmActionDialog";

function statusBadgeVariant(status: FeedRecordingRun["status"]) {
  switch (status) {
    case "running":
      return "default";
    case "completed":
      return "secondary";
    case "failed":
      return "destructive";
    default:
      return "outline";
  }
}

export function FeedRecorderPage() {
  const queryClient = useQueryClient();

  const [selectedStrategies, setSelectedStrategies] = useState<string[]>(["orb"]);
  const [symbolsText, setSymbolsText] = useState("NIFTY,BANKNIFTY,FINNIFTY");
  const [extraTokensText, setExtraTokensText] = useState("");
  const [atmRange, setAtmRange] = useState("10");
  const [brokerName, setBrokerName] = useState("zerodha");
  const [enableGlScan, setEnableGlScan] = useState(false);
  const [startTime, setStartTime] = useState("09:14:00");
  const [endTime, setEndTime] = useState("15:31:00");
  const [scheduleDays, setScheduleDays] = useState(2);
  const [includeToday, setIncludeToday] = useState(true);
  const [scheduleName, setScheduleName] = useState("");
  const [feedWsUrl, setFeedWsUrl] = useState("");
  const [feedRestUrl, setFeedRestUrl] = useState("");

  const [selectedLogRunId, setSelectedLogRunId] = useState<number | null>(null);
  const [deleteTargetDate, setDeleteTargetDate] = useState<string | null>(null);

  // ── Queries ────────────────────────────────────────────────────────────────
  const { data: presetsData, refetch: refetchPresets, isFetching: presetsFetching } = useQuery({
    queryKey: ["feed-recorder-presets", selectedStrategies.join(","), scheduleDays, includeToday],
    queryFn: () =>
      feedRecorderApi.getPresets({
        strategies: selectedStrategies.join(","),
        days: scheduleDays,
        include_today: includeToday,
      }),
  });

  useEffect(() => {
    if (!presetsData) return;
    if (!feedWsUrl && presetsData.defaults.feed_ws_url) {
      setFeedWsUrl(presetsData.defaults.feed_ws_url);
    }
    if (!feedRestUrl && presetsData.defaults.feed_rest_url) {
      setFeedRestUrl(presetsData.defaults.feed_rest_url);
    }
  }, [presetsData, feedWsUrl, feedRestUrl]);

  const { data: runsData } = useQuery({
    queryKey: ["feed-recorder-runs"],
    queryFn: () => feedRecorderApi.listRuns(60),
    refetchInterval: (q) => {
      const hasActive = (q.state.data?.runs ?? []).some((r) =>
        ["queued", "running", "stopping"].includes(r.status),
      );
      return hasActive ? 4000 : false;
    },
  });

  const { data: schedulesData } = useQuery({
    queryKey: ["feed-recorder-schedules"],
    queryFn: feedRecorderApi.listSchedules,
  });

  const { data: datasetsData, refetch: refetchDatasets } = useQuery({
    queryKey: ["feed-recorder-datasets"],
    queryFn: feedRecorderApi.listDatasets,
  });

  const { data: logsData, refetch: refetchLogs } = useQuery({
    queryKey: ["feed-recorder-logs", selectedLogRunId],
    queryFn: () => feedRecorderApi.getRunLogs(selectedLogRunId!, 300),
    enabled: selectedLogRunId !== null,
    refetchInterval: (q) =>
      q.state.data && ["queued", "running", "stopping"].includes(q.state.data.status)
        ? 3000
        : false,
  });

  // Auto-apply strategy suggestion cleanly whenever user clicks strategies
  const toggleStrategy = (code: string) => {
    const next = selectedStrategies.includes(code)
      ? selectedStrategies.filter((c) => c !== code)
      : [...selectedStrategies, code];
    setSelectedStrategies(next);

    const presets = presetsData?.presets ?? [];
    const matched = presets.filter((p) => next.includes(p.code));
    if (matched.length > 0) {
      const syms: string[] = [];
      let maxAtm = 0;
      let gl = false;
      matched.forEach((m) => {
        m.symbols.forEach((s) => {
          if (!syms.includes(s)) syms.push(s);
        });
        maxAtm = Math.max(maxAtm, m.atm_range);
        gl = gl || m.enable_gl_scan;
      });
      setSymbolsText(syms.join(","));
      setAtmRange(String(maxAtm));
      setEnableGlScan(gl);
    }
  };

  const buildPayload = () => ({
    name: scheduleName.trim() || undefined,
    strategies: selectedStrategies,
    symbols: symbolsText
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
    extra_tokens: extraTokensText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    atm_range: Math.max(0, Number(atmRange) || 0),
    broker_name: brokerName,
    enable_gl_scan: enableGlScan,
    start_time: startTime.trim() || "09:14:00",
    end_time: endTime.trim() || "15:31:00",
    feed_ws_url: feedWsUrl.trim() || undefined,
    feed_rest_url: feedRestUrl.trim() || undefined,
  });

  // ── Mutations ──────────────────────────────────────────────────────────────
  const startNowMut = useMutation({
    mutationFn: () => feedRecorderApi.startManualRun(buildPayload()),
    onSuccess: (res) => {
      notify.success(`Queued on-demand recording run #${res.run.id} for ${res.run.trade_date}`);
      setSelectedLogRunId(res.run.id);
      queryClient.invalidateQueries({ queryKey: ["feed-recorder-runs"] });
    },
    onError: (err: any) => notify.error(err?.message ?? "Failed to queue manual recording"),
  });

  const scheduleMut = useMutation({
    mutationFn: () =>
      feedRecorderApi.createSchedule({
        ...buildPayload(),
        days: scheduleDays,
        include_today: includeToday,
      }),
    onSuccess: (res) => {
      notify.success(
        `Scheduled ${res.runs.length} trading day(s): ${res.schedule.scheduled_dates.join(", ")}`,
      );
      queryClient.invalidateQueries({ queryKey: ["feed-recorder-schedules"] });
      queryClient.invalidateQueries({ queryKey: ["feed-recorder-runs"] });
    },
    onError: (err: any) => notify.error(err?.message ?? "Failed to create recording schedule"),
  });

  const stopRunMut = useMutation({
    mutationFn: (runId: number) => feedRecorderApi.stopRun(runId),
    onSuccess: (res) => {
      notify.success(`Run #${res.run.id} -> ${res.run.status}`);
      queryClient.invalidateQueries({ queryKey: ["feed-recorder-runs"] });
    },
    onError: (err: any) => notify.error(err?.message ?? "Failed to stop run"),
  });

  const cancelSchedMut = useMutation({
    mutationFn: (schedId: number) => feedRecorderApi.cancelSchedule(schedId),
    onSuccess: (res) => {
      notify.success(`Cancelled schedule (${res.cancelled_runs} queued run(s) cancelled)`);
      queryClient.invalidateQueries({ queryKey: ["feed-recorder-schedules"] });
      queryClient.invalidateQueries({ queryKey: ["feed-recorder-runs"] });
    },
    onError: (err: any) => notify.error(err?.message ?? "Failed to cancel schedule"),
  });

  const deleteDatasetMut = useMutation({
    mutationFn: (dateStr: string) => feedRecorderApi.deleteDataset(dateStr),
    onSuccess: (res) => {
      notify.success(`Deleted recorded dataset for ${res.deleted}`);
      setDeleteTargetDate(null);
      queryClient.invalidateQueries({ queryKey: ["feed-recorder-datasets"] });
    },
    onError: (err: any) => notify.error(err?.message ?? "Failed to delete dataset"),
  });

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    notify.success(`Copied ${label}`);
  };

  const runs = runsData?.runs ?? [];
  const schedules = schedulesData?.schedules ?? [];
  const datasets = datasetsData?.datasets ?? [];
  const activeRun = runs.find((r) => ["running", "stopping"].includes(r.status));
  const feedReachable = presetsData?.feed_status?.reachable ?? false;
  const suggestionNotes = presetsData?.suggestion?.notes ?? [];

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Radio className="h-6 w-6 text-primary" />
            Feed Recorder
          </h1>
          <p className="text-sm text-muted-foreground">
            Schedule strategy-suggested live tick recording for upcoming trading days, inspect logs, and replay offline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={feedReachable ? "default" : "destructive"} className="gap-1.5 py-1">
            {feedReachable ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
            {feedReachable ? "quant/feeds Online" : "quant/feeds Offline"}
          </Badge>
          {activeRun && (
            <Badge variant="secondary" className="gap-1.5 py-1">
              <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-500" />
              Recording #{activeRun.id} ({activeRun.trade_date})
            </Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetchPresets();
              queryClient.invalidateQueries({ queryKey: ["feed-recorder-runs"] });
              refetchDatasets();
            }}
          >
            <RefreshCw className={`h-4 w-4 mr-1.5 ${presetsFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <Tabs defaultValue="configure" className="space-y-4">
        <TabsList>
          <TabsTrigger value="configure" className="gap-1.5">
            <CalendarClock className="h-4 w-4" />
            Strategy & Schedule
          </TabsTrigger>
          <TabsTrigger value="runs" className="gap-1.5">
            <ScrollText className="h-4 w-4" />
            Runs & Logs ({runs.length})
          </TabsTrigger>
          <TabsTrigger value="datasets" className="gap-1.5">
            <FolderArchive className="h-4 w-4" />
            Recorded Data ({datasets.length})
          </TabsTrigger>
        </TabsList>

        {/* ── Tab 1: Strategy Presets, Custom Symbols & Scheduling ────────── */}
        <TabsContent value="configure" className="space-y-6">
          {/* Strategy Selector */}
          <div className="rounded-lg border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  1. Pick Strategies to Record Data For
                </h2>
                <p className="text-xs text-muted-foreground">
                  Selecting strategies auto-suggests required indices, option chain range, and 09:25 GL scan. You can customize or add more below.
                </p>
              </div>
              <span className="text-xs text-muted-foreground">
                {selectedStrategies.length} selected
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {(presetsData?.presets ?? []).map((preset) => {
                const active = selectedStrategies.includes(preset.code);
                return (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => toggleStrategy(preset.code)}
                    className={`text-left rounded-md border p-3 transition-colors ${
                      active
                        ? "border-primary bg-primary/10"
                        : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-xs font-semibold uppercase">
                        {preset.code}
                      </span>
                      {preset.enable_gl_scan && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                          09:25 GL
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                      {preset.category}
                    </div>
                    <div className="text-[11px] text-foreground/80 mt-1">
                      {preset.symbols.join(", ")}
                      {preset.atm_range > 0 ? ` · ATM ±${preset.atm_range}` : ""}
                    </div>
                  </button>
                );
              })}
            </div>

            {suggestionNotes.length > 0 && (
              <div className="rounded-md bg-muted/40 border px-3 py-2 text-xs space-y-1">
                <div className="font-medium text-foreground">Suggested Data Requirements:</div>
                {suggestionNotes.map((n, i) => (
                  <div key={i} className="text-muted-foreground">• {n}</div>
                ))}
              </div>
            )}
          </div>

          {/* Customizations + Schedule Settings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-lg border bg-card p-5 space-y-4">
              <h2 className="text-base font-semibold">2. Customize Recorded Instruments</h2>

              <div className="space-y-2">
                <label className="text-xs font-medium">Spot / Index Symbols (comma-separated)</label>
                <Input
                  value={symbolsText}
                  onChange={(e) => setSymbolsText(e.target.value)}
                  placeholder="NIFTY,BANKNIFTY,FINNIFTY"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium">Add Extra Stocks / Tokens (optional)</label>
                <Input
                  value={extraTokensText}
                  onChange={(e) => setExtraTokensText(e.target.value)}
                  placeholder="RELIANCE,HDFCBANK,260105"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium">Option Strikes (ATM ± N, 0 = none)</label>
                  <Input
                    type="number"
                    min={0}
                    max={50}
                    value={atmRange}
                    onChange={(e) => setAtmRange(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium">Common Feed Broker</label>
                  <Select value={brokerName} onValueChange={setBrokerName}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="zerodha">zerodha</SelectItem>
                      <SelectItem value="angel_broking">angel_broking</SelectItem>
                      <SelectItem value="alice_blue">alice_blue</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium">Start Time (IST)</label>
                  <Input value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium">End Time (IST)</label>
                  <Input value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
                <div>
                  <div className="text-sm font-medium">Capture 09:25 NSE Gainers/Losers Scan</div>
                  <div className="text-xs text-muted-foreground">
                    Saves `gl_scan.csv`/`.json` and subscribes scanned stock tokens.
                  </div>
                </div>
                <Switch checked={enableGlScan} onCheckedChange={setEnableGlScan} />
              </div>
            </div>

            <div className="rounded-lg border bg-card p-5 space-y-4">
              <h2 className="text-base font-semibold">3. Run Now or Schedule Next Trading Days</h2>

              <div className="space-y-2">
                <label className="text-xs font-medium">Schedule Label (optional)</label>
                <Input
                  value={scheduleName}
                  onChange={(e) => setScheduleName(e.target.value)}
                  placeholder="e.g. ORB + GL 2-day test capture"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium">Next Trading Days to Record</label>
                <div className="flex flex-wrap items-center gap-2">
                  {[1, 2, 3, 5].map((n) => (
                    <Button
                      key={n}
                      type="button"
                      size="sm"
                      variant={scheduleDays === n ? "default" : "outline"}
                      onClick={() => setScheduleDays(n)}
                    >
                      {n} {n === 1 ? "day" : "days"}
                    </Button>
                  ))}
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    className="w-20 h-9"
                    value={scheduleDays}
                    onChange={(e) => setScheduleDays(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
                <div>
                  <div className="text-sm font-medium">Include Today (if trading day)</div>
                  <div className="text-xs text-muted-foreground">
                    Uncheck to start from tomorrow’s next open market day.
                  </div>
                </div>
                <Switch checked={includeToday} onCheckedChange={setIncludeToday} />
              </div>

              <div className="rounded-md bg-muted/40 border px-3 py-2.5 space-y-1.5">
                <div className="text-xs font-medium">Resolved Trading Dates (TradingCalendar):</div>
                <div className="flex flex-wrap gap-1.5">
                  {(presetsData?.preview_dates ?? []).map((dt) => (
                    <Badge key={dt} variant="secondary" className="font-mono text-xs">
                      {dt}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <Button
                  type="button"
                  onClick={() => scheduleMut.mutate()}
                  disabled={scheduleMut.isPending}
                  className="gap-2"
                >
                  <CalendarClock className="h-4 w-4" />
                  Schedule {scheduleDays} Trading Day{scheduleDays > 1 ? "s" : ""}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => startNowMut.mutate()}
                  disabled={startNowMut.isPending}
                  className="gap-2"
                >
                  <Play className="h-4 w-4" />
                  Start Recording Today Now
                </Button>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* ── Tab 2: Schedules, Runs & Live Logs ──────────────────────────── */}
        <TabsContent value="runs" className="space-y-6">
          {/* Multi-day Schedules */}
          {schedules.length > 0 && (
            <div className="rounded-lg border bg-card p-4 space-y-3">
              <h3 className="text-sm font-semibold">Saved Recording Schedules</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground text-left">
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Strategies</th>
                      <th className="py-2 pr-3">Dates</th>
                      <th className="py-2 pr-3">Window</th>
                      <th className="py-2 pr-3">State</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {schedules.map((s) => (
                      <tr key={s.id} className="border-b last:border-0">
                        <td className="py-2 pr-3 font-medium">{s.name || `#${s.id}`}</td>
                        <td className="py-2 pr-3 font-mono">{s.strategies.join(", ") || "custom"}</td>
                        <td className="py-2 pr-3 font-mono">{s.scheduled_dates.join(", ")}</td>
                        <td className="py-2 pr-3 font-mono">
                          {s.start_time}–{s.end_time}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge variant={s.is_active ? "default" : "outline"}>
                            {s.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-2 text-right">
                          {s.is_active && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-xs text-destructive"
                              onClick={() => cancelSchedMut.mutate(s.id)}
                            >
                              Cancel Queued
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Runs + Log Viewer */}
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <div className="xl:col-span-3 rounded-lg border bg-card p-4 space-y-3">
              <h3 className="text-sm font-semibold">Recording Runs</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground text-left">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">Date</th>
                      <th className="py-2 pr-2">Mode</th>
                      <th className="py-2 pr-2">Strategies / Symbols</th>
                      <th className="py-2 pr-2">Ticks</th>
                      <th className="py-2 pr-2">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          No recording runs yet. Use Strategy &amp; Schedule to create one.
                        </td>
                      </tr>
                    ) : (
                      runs.map((r) => (
                        <tr key={r.id} className="border-b last:border-0">
                          <td className="py-2 pr-2 font-mono">{r.id}</td>
                          <td className="py-2 pr-2 font-mono">{r.trade_date}</td>
                          <td className="py-2 pr-2">{r.trigger_mode}</td>
                          <td className="py-2 pr-2">
                            <div className="font-mono">{r.strategies.join(", ") || "custom"}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {r.symbols.join(", ")} (ATM ±{r.atm_range})
                            </div>
                          </td>
                          <td className="py-2 pr-2 font-mono">{r.ticks_recorded.toLocaleString()}</td>
                          <td className="py-2 pr-2">
                            <Badge variant={statusBadgeVariant(r.status)}>{r.status}</Badge>
                            {r.error_message && (
                              <div className="text-[11px] text-destructive mt-0.5 max-w-[180px] truncate" title={r.error_message}>
                                {r.error_message}
                              </div>
                            )}
                          </td>
                          <td className="py-2 text-right space-x-1">
                            <Button
                              size="sm"
                              variant={selectedLogRunId === r.id ? "default" : "outline"}
                              className="h-7 px-2 text-xs"
                              onClick={() => setSelectedLogRunId(r.id)}
                            >
                              <FileText className="h-3.5 w-3.5 mr-1" />
                              Logs
                            </Button>
                            {["queued", "running"].includes(r.status) && (
                              <Button
                                size="sm"
                                variant="destructive"
                                className="h-7 px-2 text-xs"
                                onClick={() => stopRunMut.mutate(r.id)}
                              >
                                <Square className="h-3 w-3 mr-1" />
                                Stop
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Logs Panel */}
            <div className="xl:col-span-2 rounded-lg border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  {selectedLogRunId ? `Run #${selectedLogRunId} Logs` : "Run Log Viewer"}
                </h3>
                {selectedLogRunId && (
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => refetchLogs()}>
                    Refresh Logs
                  </Button>
                )}
              </div>
              <pre className="h-[420px] overflow-auto rounded-md bg-zinc-950 text-zinc-100 p-3 text-[11px] font-mono leading-relaxed">
                {selectedLogRunId === null
                  ? "Select any run on the left to inspect its recorder log output."
                  : !logsData?.exists
                    ? `Log file not written yet (${logsData?.log_file ?? ""}).`
                    : (logsData.lines ?? []).join("\n") || "(Log file is empty)"}
              </pre>
            </div>
          </div>
        </TabsContent>

        {/* ── Tab 3: Recorded Datasets Browser ────────────────────────────── */}
        <TabsContent value="datasets" className="space-y-4">
          <div className="rounded-lg border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Database className="h-4 w-4 text-primary" />
                  Recorded Market Days
                </h3>
                <p className="text-xs text-muted-foreground font-mono">
                  {datasetsData?.dataset_root ?? "/app/dataset/recorded"}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => refetchDatasets()}>
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Rescan
              </Button>
            </div>

            {datasets.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No recorded day folders found yet.
              </div>
            ) : (
              <div className="space-y-3">
                {datasets.map((ds) => {
                  const ticks = Number((ds.summary?.ticks_recorded as number) ?? 0);
                  const tokens = Number((ds.summary?.tokens_subscribed as number) ?? 0);
                  return (
                    <div key={ds.date} className="rounded-md border p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-base font-semibold">{ds.date}</span>
                          <Badge variant="secondary">{ds.total_size_human}</Badge>
                          {ticks > 0 && (
                            <Badge variant="outline" className="font-mono">
                              {ticks.toLocaleString()} ticks · {tokens} tokens
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1.5"
                            onClick={() => copyText(ds.replay_cli, "Replay CLI command")}
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy Replay Command
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs text-destructive"
                            onClick={() => setDeleteTargetDate(ds.date)}
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                            Delete
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {ds.files.map((f) => (
                          <Badge key={f.name} variant="outline" className="font-mono text-[11px]">
                            {f.name} ({f.size_human})
                          </Badge>
                        ))}
                      </div>

                      <div className="rounded bg-muted/40 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground overflow-x-auto">
                        {ds.replay_cli}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <ConfirmActionDialog
        open={deleteTargetDate !== null}
        onOpenChange={(open) => !open && setDeleteTargetDate(null)}
        title={`Delete recorded data for ${deleteTargetDate}?`}
        description="This permanently removes ticks, 1m candles, instruments, and GL scan files for that date."
        confirmLabel="Delete Dataset"
        onConfirm={() => deleteTargetDate && deleteDatasetMut.mutate(deleteTargetDate)}
      />
    </div>
  );
}
