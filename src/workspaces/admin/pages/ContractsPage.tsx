/**
 * ContractsPage — manage quant/contracts masters, cache state, broker credentials/tokens,
 * merged contract lookups, and service logs from the Admin UI.
 */

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GitMerge,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Settings2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  appApi,
  type AppStateResponse,
  type ContractBrokerAccount,
} from "@/services/api/app.api";
import { brokerApi } from "@/services/api/broker.api";
import { PageHeader, StatusBadge, notify } from "@/workspaces/shared";

function formatApiError(err: any, fallback: string): string {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string" && detail) return detail;
  if (detail && typeof detail === "object") {
    return detail.message || detail.msg || JSON.stringify(detail);
  }
  return err?.message || fallback;
}

function cacheBadge(cacheInit: number) {
  if (cacheInit === 1) return { status: "active", label: "Loaded (1)" };
  if (cacheInit === -1) return { status: "pending", label: "Syncing (-1)" };
  return { status: "warning", label: "Not Loaded (0)" };
}

export function ContractsPage() {
  const queryClient = useQueryClient();

  // Token modal state
  const [tokenBroker, setTokenBroker] = useState<string | null>(null);
  const [requestTokenInput, setRequestTokenInput] = useState("");
  const [authCodeInput, setAuthCodeInput] = useState("");
  const [accessTokenInput, setAccessTokenInput] = useState("");
  const [refreshTokenInput, setRefreshTokenInput] = useState("");
  const [feedTokenInput, setFeedTokenInput] = useState("");

  // Edit / Create Account modal state
  const [acctModalOpen, setAcctModalOpen] = useState(false);
  const [acctId, setAcctId] = useState<number | undefined>(undefined);
  const [acctBroker, setAcctBroker] = useState("zerodha");
  const [acctClientId, setAcctClientId] = useState("");
  const [acctApiKey, setAcctApiKey] = useState("");
  const [acctApiSecret, setAcctApiSecret] = useState("");
  const [acctPassword, setAcctPassword] = useState("");
  const [acctTotpSecret, setAcctTotpSecret] = useState("");
  const [acctProxy, setAcctProxy] = useState("");
  const [acctAutoLogin, setAcctAutoLogin] = useState(true);

  // Instrument search state
  const [searchBroker, setSearchBroker] = useState("zerodha");
  const [searchSymbol, setSearchSymbol] = useState("NIFTY");
  const [searchToken, setSearchToken] = useState("");
  const [searchExchange, setSearchExchange] = useState("");
  const [searchSegment, setSearchSegment] = useState("");
  const [searchOption, setSearchOption] = useState("");
  const [searchStrike, setSearchStrike] = useState("");
  const [searchExpiry, setSearchExpiry] = useState("");
  const [searchCount, setSearchCount] = useState("25");
  const [searchTriggered, setSearchTriggered] = useState(false);

  // Logs viewer state
  const [logFile, setLogFile] = useState("app_logger");
  const [logTail, setLogTail] = useState("200");

  // ── Queries ───────────────────────────────────────────────────────────────
  const {
    data: appState,
    isLoading: stateLoading,
    isFetching: stateFetching,
    error: stateError,
    refetch: refetchState,
  } = useQuery<AppStateResponse>({
    queryKey: ["contracts-app-state"],
    queryFn: () => appApi.getAppState(),
    retry: 0,
  });

  const { data: logsData, isFetching: logsFetching, refetch: refetchLogs } = useQuery({
    queryKey: ["contracts-logs", logFile, logTail],
    queryFn: () => appApi.getLogs(logFile, Number(logTail) || 200),
    retry: 0,
  });

  const {
    data: searchRes,
    isFetching: searchFetching,
    error: searchError,
    refetch: runSearch,
  } = useQuery({
    queryKey: [
      "contracts-instrument-search",
      searchBroker,
      searchSymbol,
      searchToken,
      searchExchange,
      searchSegment,
      searchOption,
      searchStrike,
      searchExpiry,
      searchCount,
    ],
    queryFn: () =>
      appApi.searchInstruments({
        broker: searchBroker,
        symbol: searchSymbol.trim() || undefined,
        token: searchToken.trim() ? Number(searchToken.trim()) : undefined,
        exchange: searchExchange.trim() || undefined,
        segment: searchSegment.trim() || undefined,
        option_type: searchOption.trim() || undefined,
        strike: searchStrike.trim() ? Number(searchStrike.trim()) : undefined,
        expiry_date: searchExpiry.trim() || undefined,
        index: 0,
        count: Number(searchCount) || 25,
      }),
    enabled: searchTriggered,
    retry: 0,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["contracts-app-state"] });
    queryClient.invalidateQueries({ queryKey: ["app-state"] });
    queryClient.invalidateQueries({ queryKey: ["contracts-logs"] });
  };

  // ── Mutations ─────────────────────────────────────────────────────────────
  const syncMutation = useMutation({
    mutationFn: (payload: {
      action: "download_broker" | "download_all" | "merge" | "reload_csvs" | "reload_db";
      broker?: string;
    }) => appApi.syncContracts(payload),
    onSuccess: (res) => {
      notify.success(res.msg || "Contracts operation completed");
      invalidateAll();
    },
    onError: (err) => {
      notify.error(formatApiError(err, "Contracts sync failed"));
      invalidateAll();
    },
  });

  const resetStateMutation = useMutation({
    mutationFn: () => appApi.resetState(),
    onSuccess: (res) => {
      notify.success(res.msg || "Cache state reset to idle");
      invalidateAll();
    },
    onError: (err) => notify.error(formatApiError(err, "Failed to reset state")),
  });

  const zerodhaOAuthMut = useMutation({
    mutationFn: () => brokerApi.contractAccountLogin("zerodha"),
    onSuccess: (data) => {
      if (data.url) window.open(data.url, "_blank");
    },
    onError: (err) => notify.error(formatApiError(err, "Unable to generate Zerodha login URL")),
  });

  const updateTokenMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      request_token?: string;
      auth_code?: string;
      access_token?: string;
      refresh_token?: string;
      feed_token?: string;
    }) => appApi.updateContractToken(payload),
    onSuccess: (res) => {
      notify.success(res.msg || "Token updated");
      setTokenBroker(null);
      setRequestTokenInput("");
      setAuthCodeInput("");
      setAccessTokenInput("");
      setRefreshTokenInput("");
      setFeedTokenInput("");
      invalidateAll();
    },
    onError: (err) => notify.error(formatApiError(err, "Token update failed")),
  });

  const saveAccountMutation = useMutation({
    mutationFn: (payload: { id?: number; name: string; params: Record<string, unknown> }) =>
      appApi.saveContractAccount(payload),
    onSuccess: (res) => {
      notify.success(res.msg || "Contract account saved");
      setAcctModalOpen(false);
      invalidateAll();
    },
    onError: (err) => notify.error(formatApiError(err, "Failed to save contract account")),
  });

  const openEditAccount = (acct?: ContractBrokerAccount) => {
    setAcctId(acct?.id);
    setAcctBroker(acct?.name || "zerodha");
    setAcctClientId(acct?.client_id || "");
    setAcctApiKey("");
    setAcctApiSecret("");
    setAcctPassword("");
    setAcctTotpSecret("");
    setAcctProxy(acct?.proxy || "");
    setAcctAutoLogin(acct?.auto_login ?? true);
    setAcctModalOpen(true);
  };

  const handleSaveAccount = () => {
    const params: Record<string, unknown> = {
      client_id: acctClientId.trim(),
      proxy: acctProxy.trim(),
      auto_login: acctAutoLogin,
    };
    if (acctApiKey.trim()) {
      params[acctBroker === "alice_blue" ? "app_id" : "api_key"] = acctApiKey.trim();
      if (acctBroker === "zerodha") params.api_key = acctApiKey.trim();
    }
    if (acctApiSecret.trim()) {
      params[acctBroker === "angel_broking" ? "client_secret" : "api_secret"] = acctApiSecret.trim();
      if (acctBroker !== "angel_broking") params.api_secret = acctApiSecret.trim();
    }
    if (acctPassword.trim()) params.password = acctPassword.trim();
    if (acctTotpSecret.trim()) params.totp_secret = acctTotpSecret.trim();
    saveAccountMutation.mutate({ id: acctId, name: acctBroker, params });
  };

  const busy =
    syncMutation.isPending ||
    resetStateMutation.isPending ||
    updateTokenMutation.isPending ||
    saveAccountMutation.isPending;

  const cacheStatus = cacheBadge(appState?.cache_init ?? 0);
  const accounts = appState?.accounts ?? [];
  const files = appState?.files ?? [];
  const loaded = appState?.loaded;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title="Contracts Manager"
          description="Monitor master CSVs, contract cache state, broker credentials/tokens, and instrument resolution"
        />
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={cacheStatus.status} label={`Cache: ${cacheStatus.label}`} />
          <StatusBadge
            status={appState?.feed_user_status === 1 ? "success" : "warning"}
            label={`Zerodha: ${appState?.feed_user_status === 1 ? "Connected" : "Not Connected"}`}
          />
          {appState?.cache_init === -1 && (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => resetStateMutation.mutate()}
              disabled={busy}
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Unlock Stuck Sync (-1)
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => syncMutation.mutate({ action: "download_all" })}
            disabled={busy}
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            {syncMutation.isPending ? "Syncing..." : "Force Full Sync"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetchState()}
            disabled={stateFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${stateFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {stateError && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {formatApiError(stateError, "Failed to reach quant/contracts service (/qcont_api/app/state).")}
        </div>
      )}

      {appState?.last_error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold">Last Contract Error</div>
            <div className="font-mono text-xs mt-0.5 break-all">{appState.last_error}</div>
          </div>
        </div>
      )}

      {appState && appState.assets_ok === false && (
        <div className="rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
          Missing asset file(s) in <code className="font-mono">{appState.assets_dir}</code> — merge requires{" "}
          <code className="font-mono">NIFTY_50.csv</code> and{" "}
          <code className="font-mono">symbol_filter_template.json</code>.
        </div>
      )}

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview" className="gap-1.5">
            <Database className="h-4 w-4" />
            Overview & Sync
          </TabsTrigger>
          <TabsTrigger value="accounts" className="gap-1.5">
            <KeyRound className="h-4 w-4" />
            Broker Accounts ({accounts.length})
          </TabsTrigger>
          <TabsTrigger value="search" className="gap-1.5">
            <Search className="h-4 w-4" />
            Instrument Lookup
          </TabsTrigger>
          <TabsTrigger value="logs" className="gap-1.5">
            <ScrollText className="h-4 w-4" />
            Logs
          </TabsTrigger>
        </TabsList>

        {/* ── Tab 1: Overview, Granular Sync & Disk Files ───────────────────── */}
        <TabsContent value="overview" className="space-y-6">
          {stateLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="rounded-lg border bg-card p-3.5">
                  <div className="text-xs text-muted-foreground">Last Contract Date</div>
                  <div className="font-mono text-base font-semibold mt-1">
                    {appState?.contract_lu || "Never"}
                  </div>
                </div>
                <div className="rounded-lg border bg-card p-3.5">
                  <div className="text-xs text-muted-foreground">Merged (In Memory)</div>
                  <div className="font-mono text-base font-semibold mt-1">
                    {(loaded?.merged_contracts ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border bg-card p-3.5">
                  <div className="text-xs text-muted-foreground">Zerodha Rows</div>
                  <div className="font-mono text-base font-semibold mt-1">
                    {(loaded?.zcontracts ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border bg-card p-3.5">
                  <div className="text-xs text-muted-foreground">AliceBlue Rows</div>
                  <div className="font-mono text-base font-semibold mt-1">
                    {(loaded?.ab_contracts ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border bg-card p-3.5">
                  <div className="text-xs text-muted-foreground">AngelOne Rows</div>
                  <div className="font-mono text-base font-semibold mt-1">
                    {(loaded?.angel_contracts ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border bg-card p-3.5">
                  <div className="text-xs text-muted-foreground">DB Instruments Cache</div>
                  <div className="font-mono text-base font-semibold mt-1">
                    {(loaded?.instruments_cache ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Granular Actions */}
              <div className="rounded-lg border bg-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">Granular Sync & Cache Controls</h2>
                    <p className="text-xs text-muted-foreground">
                      Download a single broker master, re-run merge on existing CSVs, or reload memory without re-downloading.
                    </p>
                  </div>
                  <div className="text-xs font-mono text-muted-foreground">
                    Dir: {appState?.contracts_dir || "-"}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => syncMutation.mutate({ action: "download_broker", broker: "zerodha" })}
                    disabled={busy}
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Download Zerodha
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => syncMutation.mutate({ action: "download_broker", broker: "alice_blue" })}
                    disabled={busy}
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Download AliceBlue
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => syncMutation.mutate({ action: "download_broker", broker: "angel_broking" })}
                    disabled={busy}
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Download AngelOne
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => syncMutation.mutate({ action: "merge" })}
                    disabled={busy}
                  >
                    <GitMerge className="h-3.5 w-3.5 mr-1.5" />
                    Merge Only
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => syncMutation.mutate({ action: "reload_csvs" })}
                    disabled={busy}
                  >
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    Reload CSVs into Memory
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => syncMutation.mutate({ action: "reload_db" })}
                    disabled={busy}
                  >
                    <Database className="h-3.5 w-3.5 mr-1.5" />
                    Reload DB Config & Instruments
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => resetStateMutation.mutate()}
                    disabled={busy}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                    Reset State (0)
                  </Button>
                </div>
              </div>

              {/* Files on Disk */}
              <div className="rounded-lg border bg-card">
                <div className="px-4 py-3 border-b flex items-center justify-between">
                  <div className="font-semibold text-sm flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-primary" />
                    Contract Master Files on Disk
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Assets:</span>
                    {Object.entries(appState?.asset_checks ?? {}).map(([fname, ok]) => (
                      <Badge key={fname} variant={ok ? "secondary" : "destructive"} className="font-mono text-[11px]">
                        {ok ? <CheckCircle2 className="h-3 w-3 mr-1" /> : null}
                        {fname}
                      </Badge>
                    ))}
                  </div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>File</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Rows</TableHead>
                      <TableHead>Size</TableHead>
                      <TableHead>Last Modified (UTC)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {files.map((f) => (
                      <TableRow key={f.name}>
                        <TableCell className="font-mono text-xs font-medium">{f.name}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{f.label}</TableCell>
                        <TableCell>
                          <StatusBadge
                            status={f.exists ? "active" : "warning"}
                            label={f.exists ? "Present" : "Missing"}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {f.row_count !== null ? f.row_count.toLocaleString() : "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{f.size_human}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {f.modified_iso ? new Date(f.modified_iso).toLocaleString() : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </TabsContent>

        {/* ── Tab 2: Broker Contract Accounts ─────────────────────────────── */}
        <TabsContent value="accounts" className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Manage credentials & daily sessions in <code className="font-mono">contract_account</code> for downloading Zerodha, AliceBlue, and AngelOne master contracts.
            </p>
            <Button size="sm" onClick={() => openEditAccount()}>
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              Add / Configure Account
            </Button>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Broker</TableHead>
                  <TableHead>Client ID</TableHead>
                  <TableHead>API Key</TableHead>
                  <TableHead>Proxy</TableHead>
                  <TableHead>Credentials</TableHead>
                  <TableHead>Login Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                      No contract_account rows found.
                    </TableCell>
                  </TableRow>
                ) : (
                  accounts.map((acc) => (
                    <TableRow key={acc.id || acc.name}>
                      <TableCell className="font-medium">{acc.name}</TableCell>
                      <TableCell className="font-mono text-xs">{acc.client_id || "-"}</TableCell>
                      <TableCell className="font-mono text-xs">{acc.api_key || "-"}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {acc.proxy || "direct"}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {acc.has_api_secret && <Badge variant="outline" className="text-[10px]">secret</Badge>}
                          {acc.has_password && <Badge variant="outline" className="text-[10px]">pwd</Badge>}
                          {acc.has_totp_secret && <Badge variant="outline" className="text-[10px]">totp</Badge>}
                          {acc.has_access_token && <Badge variant="secondary" className="text-[10px]">token</Badge>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={acc.login_status === "Connected" ? "success" : "warning"}
                          label={acc.login_status}
                        />
                        {acc.login_error && (
                          <div className="text-[11px] text-destructive mt-0.5 max-w-xs truncate" title={acc.login_error}>
                            {acc.login_error}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {acc.name === "zerodha" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => zerodhaOAuthMut.mutate()}
                            >
                              <ExternalLink className="h-3 w-3 mr-1" />
                              OAuth
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => setTokenBroker(acc.name)}
                          >
                            <KeyRound className="h-3 w-3 mr-1" />
                            Token / Login
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs"
                            onClick={() => openEditAccount(acc)}
                          >
                            <Settings2 className="h-3 w-3 mr-1" />
                            Edit
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* ── Tab 3: Instrument Search / Verify ───────────────────────────── */}
        <TabsContent value="search" className="space-y-4">
          <div className="rounded-lg border bg-card p-4 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              <div>
                <label className="text-xs font-medium">Broker View</label>
                <Select value={searchBroker} onValueChange={setSearchBroker}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="zerodha">zerodha</SelectItem>
                    <SelectItem value="alice_blue">alice_blue</SelectItem>
                    <SelectItem value="angel_broking">angel_broking</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium">Symbol</label>
                <Input className="mt-1" value={searchSymbol} onChange={(e) => setSearchSymbol(e.target.value)} placeholder="NIFTY" />
              </div>
              <div>
                <label className="text-xs font-medium">Token</label>
                <Input className="mt-1" value={searchToken} onChange={(e) => setSearchToken(e.target.value)} placeholder="Optional" />
              </div>
              <div>
                <label className="text-xs font-medium">Exchange</label>
                <Input className="mt-1" value={searchExchange} onChange={(e) => setSearchExchange(e.target.value)} placeholder="NSE / NFO" />
              </div>
              <div>
                <label className="text-xs font-medium">Segment</label>
                <Input className="mt-1" value={searchSegment} onChange={(e) => setSearchSegment(e.target.value)} placeholder="CE / PE / FUT" />
              </div>
              <div>
                <label className="text-xs font-medium">Strike</label>
                <Input className="mt-1" value={searchStrike} onChange={(e) => setSearchStrike(e.target.value)} placeholder="24500" />
              </div>
              <div>
                <label className="text-xs font-medium">Expiry</label>
                <Input className="mt-1" value={searchExpiry} onChange={(e) => setSearchExpiry(e.target.value)} placeholder="YYYY-MM-DD" />
              </div>
              <div>
                <label className="text-xs font-medium">Limit</label>
                <Input className="mt-1" type="number" min={1} max={200} value={searchCount} onChange={(e) => setSearchCount(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="text-xs text-muted-foreground">
                {searchRes ? `${searchRes.count.toLocaleString()} total matches (showing up to ${searchCount})` : "Enter filters and run lookup against merged_contracts cache."}
              </div>
              <Button
                size="sm"
                onClick={() => {
                  if (!searchTriggered) setSearchTriggered(true);
                  else runSearch();
                }}
                disabled={searchFetching}
              >
                <Search className="h-3.5 w-3.5 mr-1.5" />
                {searchFetching ? "Searching..." : "Search Instruments"}
              </Button>
            </div>
          </div>

          {searchError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {formatApiError(searchError, "Instrument lookup failed.")}
            </div>
          )}

          {searchRes && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Symbol</TableHead>
                    <TableHead>Exch / Seg</TableHead>
                    <TableHead>Expiry</TableHead>
                    <TableHead>Strike</TableHead>
                    <TableHead>Lot / Tick</TableHead>
                    <TableHead>Zerodha</TableHead>
                    <TableHead>AliceBlue</TableHead>
                    <TableHead>AngelOne</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {searchRes.instruments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                        No matching contracts found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    searchRes.instruments.map((ins, i) => (
                      <TableRow key={`${ins.name}-${ins.expiry_date}-${ins.strike_price}-${i}`}>
                        <TableCell className="font-medium text-xs">{ins.name}</TableCell>
                        <TableCell className="font-mono text-xs">{ins.exchange} / {ins.instrument_type}</TableCell>
                        <TableCell className="font-mono text-xs">{ins.expiry_date || "-"}</TableCell>
                        <TableCell className="font-mono text-xs">{ins.strike_price ?? "-"}</TableCell>
                        <TableCell className="font-mono text-xs">{ins.lot_size} / {ins.pip_size}</TableCell>
                        <TableCell className="font-mono text-xs">
                          <div>{ins.tradingsymbol?.zerodha || "-"}</div>
                          <div className="text-muted-foreground">{ins.token?.zerodha || ""}</div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          <div>{ins.tradingsymbol?.alice_blue || "-"}</div>
                          <div className="text-muted-foreground">{ins.token?.alice_blue || ""}</div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          <div>{ins.tradingsymbol?.angel_broking || "-"}</div>
                          <div className="text-muted-foreground">{ins.token?.angel_broking || ""}</div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* ── Tab 4: Logs Viewer ──────────────────────────────────────────── */}
        <TabsContent value="logs" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Select value={logFile} onValueChange={setLogFile}>
                <SelectTrigger className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="app_logger">app_logger.log</SelectItem>
                  <SelectItem value="seldom_logger">seldom_logger.log</SelectItem>
                  <SelectItem value="http_logger">http_logger.log</SelectItem>
                  <SelectItem value="instrument_error_log">instrument_error_log.log</SelectItem>
                </SelectContent>
              </Select>
              <Select value={logTail} onValueChange={setLogTail}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="100">Last 100</SelectItem>
                  <SelectItem value="200">Last 200</SelectItem>
                  <SelectItem value="500">Last 500</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button size="sm" variant="outline" onClick={() => refetchLogs()} disabled={logsFetching}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${logsFetching ? "animate-spin" : ""}`} />
              Reload Logs
            </Button>
          </div>
          <div className="rounded-lg border bg-muted/40 p-3">
            <div className="text-[11px] font-mono text-muted-foreground mb-2">
              {logsData?.path || "-"} {logsData && !logsData.exists ? "(file not created yet)" : ""}
            </div>
            <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-[460px] overflow-y-auto">
              {(logsData?.lines ?? []).length > 0 ? logsData!.lines.join("\n") : "No log lines recorded yet."}
            </pre>
          </div>
        </TabsContent>
      </Tabs>

      {/* ── Update Token / Auto-login Dialog ──────────────────────────────── */}
      <Dialog open={tokenBroker !== null} onOpenChange={(o) => !o && setTokenBroker(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Session / Token ({tokenBroker})</DialogTitle>
            <DialogDescription>
              Exchange a one-time OAuth token/code or paste a direct daily access token. Leave all fields blank to attempt TOTP/auto-login.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {tokenBroker === "zerodha" && (
              <div>
                <label className="text-xs font-medium">request_token (from Kite OAuth redirect)</label>
                <Input
                  className="mt-1 font-mono text-xs"
                  value={requestTokenInput}
                  onChange={(e) => setRequestTokenInput(e.target.value)}
                  placeholder="Optional: exchange for access_token"
                />
              </div>
            )}
            {tokenBroker === "alice_blue" && (
              <div>
                <label className="text-xs font-medium">authCode (from A3 login)</label>
                <Input
                  className="mt-1 font-mono text-xs"
                  value={authCodeInput}
                  onChange={(e) => setAuthCodeInput(e.target.value)}
                  placeholder="Optional: exchange for userSession"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-medium">
                {tokenBroker === "angel_broking" ? "jwtToken / auth_token" : "access_token / userSession"}
              </label>
              <Input
                className="mt-1 font-mono text-xs"
                value={accessTokenInput}
                onChange={(e) => setAccessTokenInput(e.target.value)}
                placeholder="Direct daily token (optional)"
              />
            </div>
            {tokenBroker === "angel_broking" && (
              <>
                <div>
                  <label className="text-xs font-medium">refresh_token</label>
                  <Input
                    className="mt-1 font-mono text-xs"
                    value={refreshTokenInput}
                    onChange={(e) => setRefreshTokenInput(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">feed_token</label>
                  <Input
                    className="mt-1 font-mono text-xs"
                    value={feedTokenInput}
                    onChange={(e) => setFeedTokenInput(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTokenBroker(null)}>
              Cancel
            </Button>
            <Button
              onClick={() =>
                tokenBroker &&
                updateTokenMutation.mutate({
                  name: tokenBroker,
                  request_token: requestTokenInput.trim() || undefined,
                  auth_code: authCodeInput.trim() || undefined,
                  access_token: accessTokenInput.trim() || undefined,
                  refresh_token: refreshTokenInput.trim() || undefined,
                  feed_token: feedTokenInput.trim() || undefined,
                })
              }
              disabled={updateTokenMutation.isPending}
            >
              {updateTokenMutation.isPending ? "Updating..." : "Save & Verify"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit / Add Contract Account Dialog ────────────────────────────── */}
      <Dialog open={acctModalOpen} onOpenChange={setAcctModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{acctId ? "Edit Contract Account" : "Add Contract Account"}</DialogTitle>
            <DialogDescription>
              Saved into <code className="font-mono">contract_account</code>. Blank secret fields keep existing stored values.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium">Broker</label>
                <Select value={acctBroker} onValueChange={setAcctBroker} disabled={acctId !== undefined}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="zerodha">zerodha</SelectItem>
                    <SelectItem value="alice_blue">alice_blue</SelectItem>
                    <SelectItem value="angel_broking">angel_broking</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium">Client ID</label>
                <Input className="mt-1 font-mono text-xs" value={acctClientId} onChange={(e) => setAcctClientId(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium">API Key / App ID</label>
                <Input className="mt-1 font-mono text-xs" value={acctApiKey} onChange={(e) => setAcctApiKey(e.target.value)} placeholder="Leave blank to keep existing" />
              </div>
              <div>
                <label className="text-xs font-medium">API Secret</label>
                <Input className="mt-1 font-mono text-xs" type="password" value={acctApiSecret} onChange={(e) => setAcctApiSecret(e.target.value)} placeholder="Leave blank to keep existing" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium">Password</label>
                <Input className="mt-1 font-mono text-xs" type="password" value={acctPassword} onChange={(e) => setAcctPassword(e.target.value)} placeholder="Leave blank to keep existing" />
              </div>
              <div>
                <label className="text-xs font-medium">TOTP Secret</label>
                <Input className="mt-1 font-mono text-xs" type="password" value={acctTotpSecret} onChange={(e) => setAcctTotpSecret(e.target.value)} placeholder="Leave blank to keep existing" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium">Proxy URL (optional)</label>
              <Input className="mt-1 font-mono text-xs" value={acctProxy} onChange={(e) => setAcctProxy(e.target.value)} placeholder="http://user:pass@ip:port" />
            </div>
            <div className="flex items-center justify-between rounded-md border px-3 py-2">
              <span className="text-xs font-medium">Auto Login</span>
              <Switch checked={acctAutoLogin} onCheckedChange={setAcctAutoLogin} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAcctModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveAccount} disabled={saveAccountMutation.isPending}>
              {saveAccountMutation.isPending ? "Saving..." : "Save Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
