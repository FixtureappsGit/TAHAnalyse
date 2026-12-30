/**
 * ChannelsPage — feed channel management (admin only).
 * Ported from AlgoHopperBot channel.component.
 *
 * Features: server list dropdown, test mode toggle, channel table with
 * broker name / login status / connection status, start/stop, switch.
 * Dynamic server URL routing.
 */

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Play, RotateCcw, RefreshCw, Square } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, StatusBadge, notify } from "@/workspaces/shared";
import { channelApi, type ChannelServer, type Channel } from "@/services/api/channel.api";

function formatApiError(err: any, fallback: string): string {
  const detail = err?.response?.data?.detail;
  if (typeof detail === "string" && detail) return detail;
  if (detail && typeof detail === "object") {
    return detail.message || detail.msg || JSON.stringify(detail);
  }
  return err?.message || fallback;
}

export function ChannelsPage() {
  const queryClient = useQueryClient();
  const [selectedServer, setSelectedServer] = useState("");
  const [testMode, setTestMode] = useState(false);

  // ── Server list ──────────────────────────────────────────────────────────
  const { data: servers = [], isLoading: serversLoading } = useQuery({
    queryKey: ["channel-servers"],
    queryFn: () => channelApi.getServerList().then((r) => r.server_list ?? []),
  });

  useEffect(() => {
    if (servers.length > 0 && !selectedServer) {
      setSelectedServer(servers[0].server_name);
      setTestMode((servers[0].feed_mode ?? servers[0].test_mode) === 1);
    }
  }, [servers, selectedServer]);

  const currentServer: ChannelServer | undefined = servers.find(
    (s) => s.server_name === selectedServer
  );

  // ── Channel list (dynamic server URL) ────────────────────────────────────
  const {
    data: channelResp,
    isLoading: channelsLoading,
    isFetching: channelsFetching,
    error: channelsError,
    refetch: refetchChannels,
  } = useQuery({
    queryKey: ["channels", currentServer?.api_url],
    queryFn: () => channelApi.getChannelList(currentServer!.api_url),
    enabled: !!currentServer?.api_url,
    retry: 0,
  });

  const channels: Channel[] = channelResp?.channel_list ?? [];

  useEffect(() => {
    if (channelResp && typeof channelResp.feed_mode === "number") {
      setTestMode(channelResp.feed_mode === 1);
    }
  }, [channelResp]);

  const refreshChannelState = () => {
    queryClient.invalidateQueries({ queryKey: ["channels", currentServer?.api_url] });
    queryClient.invalidateQueries({ queryKey: ["channel-servers"] });
  };

  // ── Mutations ─────────────────────────────────────────────────────────────
  const startStopMutation = useMutation({
    mutationFn: ({
      bname,
      action,
      accountId,
    }: {
      bname: string;
      action: "start" | "stop" | "restart";
      accountId?: string;
    }) => channelApi.startStopChannel(bname, action, currentServer!.api_url, accountId),
    onSuccess: (_d, vars) => {
      const label =
        vars.action === "start" ? "Started" : vars.action === "stop" ? "Stopped" : "Restarted";
      notify.success(`Channel ${label} successfully`);
      refreshChannelState();
    },
    onError: (err, vars) => {
      notify.error(formatApiError(err, `Failed to ${vars.action} channel`));
    },
  });

  const switchMutation = useMutation({
    mutationFn: ({ bname, accountId }: { bname: string; accountId?: string }) =>
      channelApi.switchChannel(bname, currentServer!.api_url, accountId),
    onSuccess: () => {
      notify.success("Channel Switched successfully");
      refreshChannelState();
    },
    onError: (err) => {
      notify.error(formatApiError(err, "Failed to switch channel"));
    },
  });

  const modeMutation = useMutation({
    mutationFn: (mode: boolean) => channelApi.setServerFeedMode(mode, currentServer!.api_url),
    onSuccess: () => {
      notify.success("Mode Updated successfully");
      refreshChannelState();
    },
    onError: (err, mode) => {
      setTestMode(!mode);
      notify.error(formatApiError(err, "Failed to update mode"));
    },
  });

  const handleModeToggle = (checked: boolean) => {
    setTestMode(checked);
    if (currentServer?.api_url) modeMutation.mutate(checked);
  };

  const anyMutating =
    startStopMutation.isPending || switchMutation.isPending || modeMutation.isPending;

  return (
    <div>
      <PageHeader
        title="Channels"
        description="Manage feed accounts, login sessions, and live broker WebSocket connections"
      />

      {/* Server selector + status + test mode toggle + manual refresh */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          {serversLoading ? (
            <Skeleton className="h-9 w-48" />
          ) : (
            <Select
              value={selectedServer}
              onValueChange={(v) => {
                setSelectedServer(v);
                const srv = servers.find((s) => s.server_name === v);
                if (srv) setTestMode((srv.feed_mode ?? srv.test_mode) === 1);
              }}
            >
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Select server" />
              </SelectTrigger>
              <SelectContent>
                {servers.map((s) => (
                  <SelectItem key={s.server_name} value={s.server_name}>
                    {s.server_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {currentServer && (
            <StatusBadge
              status={currentServer.server_status === "reachable" ? "active" : "warning"}
              label={currentServer.server_status === "reachable" ? "Reachable" : "Not Reachable"}
            />
          )}

          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Test Mode</span>
            <Switch
              checked={testMode}
              onCheckedChange={handleModeToggle}
              disabled={!currentServer?.api_url || modeMutation.isPending}
            />
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => refetchChannels()}
          disabled={!currentServer?.api_url || channelsFetching}
        >
          <RefreshCw className={`h-4 w-4 mr-1.5 ${channelsFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {!serversLoading && currentServer && !currentServer.api_url && (
        <div className="mb-4 rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
          Missing <code className="font-mono">{currentServer.server_name}_api_url</code> in{" "}
          <code className="font-mono">config_data</code>. Configure it to query channel status.
        </div>
      )}

      {channelsError && (
        <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {formatApiError(channelsError, "Unable to load channels from feed server.")}
        </div>
      )}

      {/* Channel table */}
      {channelsLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account / Client ID</TableHead>
                <TableHead>Broker</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Login Status</TableHead>
                <TableHead>WebSocket Status</TableHead>
                <TableHead>Subscriptions</TableHead>
                <TableHead className="w-40 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {channels.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                    No channels found.
                  </TableCell>
                </TableRow>
              ) : (
                channels.map((ch: Channel, idx: number) => {
                  const isConnected = ch.channel_status?.toLowerCase() === "connected";
                  const sockState = ch.socket_state ?? (isConnected ? 2 : 0);
                  const isLoggedIn = ch.login_status?.toLowerCase() === "connected";
                  const targetBroker = ch.api_name || ch.broker_name;
                  return (
                    <TableRow key={ch.account_id || `${ch.broker_name}-${idx}`}>
                      <TableCell>
                        <div className="font-mono text-sm font-medium">
                          {ch.client_id || `Account #${ch.account_id ?? idx + 1}`}
                        </div>
                        {ch.account_id && (
                          <div className="text-xs text-muted-foreground">ID: {ch.account_id}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{ch.broker_name}</div>
                        {ch.api_name && ch.api_name !== ch.broker_name && (
                          <div className="text-xs text-muted-foreground">{ch.api_name}</div>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{ch.priority ?? "-"}</TableCell>
                      <TableCell>
                        <StatusBadge
                          status={isLoggedIn ? "success" : "warning"}
                          label={ch.login_status || "Not Connected"}
                        />
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={
                            isConnected
                              ? sockState === 1
                                ? "pending"
                                : "running"
                              : "stopped"
                          }
                          label={
                            isConnected
                              ? sockState === 1
                                ? "Connecting"
                                : "Connected"
                              : "Disconnected"
                          }
                        />
                      </TableCell>
                      <TableCell>
                        {isConnected ? (
                          <Badge variant="outline" className="font-mono text-xs">
                            {ch.tokens_count ?? 0} tokens
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() =>
                              startStopMutation.mutate({
                                bname: targetBroker,
                                action: isConnected ? "stop" : "start",
                                accountId: ch.account_id,
                              })
                            }
                            disabled={anyMutating}
                            title={isConnected ? "Stop WebSocket" : "Start WebSocket"}
                          >
                            {isConnected ? (
                              <Square className="h-4 w-4 text-destructive" />
                            ) : (
                              <Play className="h-4 w-4 text-success" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() =>
                              startStopMutation.mutate({
                                bname: targetBroker,
                                action: "restart",
                                accountId: ch.account_id,
                              })
                            }
                            disabled={anyMutating}
                            title="Restart WebSocket"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() =>
                              switchMutation.mutate({
                                bname: targetBroker,
                                accountId: ch.account_id,
                              })
                            }
                            disabled={anyMutating}
                            title="Switch to this channel"
                          >
                            <ArrowLeftRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
