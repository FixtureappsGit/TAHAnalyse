/**
 * AddStrategyModal — full strategy configuration modal.
 * Supports both Add and Edit modes.
 *
 * Edit mode: strategy dropdown is shown but disabled (can't change type).
 *            Broker is enabled (can be reassigned).
 *            Form pre-populates from existing thread settings.
 */

import { useState, useMemo, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type UseFormSetValue } from "react-hook-form";
import { Loader2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

import { DynamicForm } from "@/workspaces/shared/dynamic-form/DynamicForm";
import { FormValues } from "@/workspaces/shared/dynamic-form/types";
import { strategyApi } from "@/services/api/strategy.api";
import { brokerApi } from "@/services/api/broker.api";
import { symbolApi } from "@/services/api/symbol.api";
import { threadApi } from "@/services/api/thread.api";
import {
  getSchemaForStrategy,
  formValuesToThreadSettings,
} from "@/lib/strategy-schemas";
import { notify } from "@/workspaces/shared";

interface AddStrategyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  editThread?: Record<string, unknown> | null;
}

export function AddStrategyModal({
  open,
  onOpenChange,
  userId,
  editThread,
}: AddStrategyModalProps) {
  const qc = useQueryClient();
  const isEdit = !!editThread;

  // ── Fetch data ────────────────────────────────────────────────────────────
  const { data: strategiesData, isLoading: strategiesLoading } = useQuery({
    queryKey: ["strategies-for-modal"],
    queryFn: () => strategyApi.listStrategies(),
    enabled: open,
  });
  const strategies = strategiesData?.strategies ?? [];

  const { data: brokersData, isLoading: brokersLoading } = useQuery({
    queryKey: ["brokers-for-modal", userId],
    queryFn: () => brokerApi.getUserBrokers({ acc_id: userId }),
    enabled: open && !!userId,
  });
  const brokerAccounts = brokersData?.broker_accounts ?? [];

  const { data: categoriesData } = useQuery({
    queryKey: ["categories-for-modal"],
    queryFn: () => symbolApi.getCategories(),
    enabled: open,
  });
  const categories = categoriesData?.categories ?? [];

  // ── Add-mode state (selectors controlled by user) ─────────────────────────
  // In edit mode these are derived from editThread, not from state.
  const [addStrategyId, setAddStrategyId] = useState("");
  const [addBrokerId, setAddBrokerId] = useState("");
  const [addFeedBrokerId, setAddFeedBrokerId] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [activeSymbolName, setActiveSymbolName] = useState("");

  // Reset modal state when opened
  useEffect(() => {
    if (open && !isEdit) {
      setAddStrategyId("");
      setAddBrokerId("");
      setAddFeedBrokerId("");
      setEnabled(false);
      setActiveSymbolName("");
    }
    if (open && isEdit && editThread) {
      setAddBrokerId("");
      const existingFeedBa = editThread.feed_ba as Record<string, unknown> | undefined;
      setAddFeedBrokerId(String(existingFeedBa?.id ?? existingFeedBa?._id ?? ""));
      setEnabled(editThread.status === "enabled");
      const sym = (editThread.settings as Record<string, any> | undefined)?.symbol;
      setActiveSymbolName(sym?.trading_symbol ?? sym?.name ?? "");
    }
  }, [open, isEdit, editThread]);

  // ── Derive IDs ────────────────────────────────────────────────────────────
  // In edit mode: compute from editThread + loaded data.
  // In add mode: use controlled state.

  const editStrategyId = useMemo(() => {
    if (!isEdit || !editThread || strategies.length === 0) return "";
    // strategy from thread list is a nested object { _id, name, ... }
    const rawStrategy = editThread.strategy as Record<string, unknown> | undefined;
    const rawId = rawStrategy?._id ?? rawStrategy?.id ?? "";
    // Match by string comparison (backend id is number, model_to_dict converts to "_id" string)
    const matched = strategies.find(
      (s) => String(s.id) === String(rawId),
    );
    return matched?.id ?? String(rawId);
  }, [isEdit, editThread, strategies]);

  const editBrokerId = useMemo(() => {
    if (!isEdit || !editThread || brokerAccounts.length === 0) return "";
    // ba from thread list is { name, client_id } — no id. Match by client_id.
    const rawBa = editThread.ba as Record<string, unknown> | undefined;
    const clientId = rawBa?.client_id as string ?? "";
    const matched = brokerAccounts.find(
      (b) => String(b.params?.client_id) === clientId,
    );
    return matched?.id ?? matched?._id ?? "";
  }, [isEdit, editThread, brokerAccounts]);

  const selectedStrategyId = isEdit ? editStrategyId : addStrategyId;
  const selectedBrokerId = isEdit ? (addBrokerId || editBrokerId) : addBrokerId;

  // ── Derived display values ─────────────────────────────────────────────────
  const selectedStrategy = strategies.find(
    (s) => String(s.id) === String(selectedStrategyId),
  );
  const strategyName = selectedStrategy?.name?.toLowerCase() ?? "";

  // Helper to resolve full symbol dict (with token & instrument.option_details) from query cache
  const findCachedSymbol = useCallback(
    (tradingSymbol: string): Record<string, unknown> | null => {
      if (!tradingSymbol) return null;
      const entries = qc.getQueriesData<Record<string, any>>({
        queryKey: ["dynamic-options", "symbols/"],
      });
      for (const [, resData] of entries) {
        const list = resData?.symbols;
        if (Array.isArray(list)) {
          const found = list.find(
            (item: any) =>
              item?.trading_symbol === tradingSymbol ||
              item?.tradingsymbol?.zerodha === tradingSymbol,
          );
          if (found) return found as Record<string, unknown>;
        }
      }
      return null;
    },
    [qc],
  );

  const strikeDiff = useMemo(() => {
    const cachedSym = findCachedSymbol(activeSymbolName) as Record<string, any> | null;
    const cachedDiff = Number(cachedSym?.instrument?.option_details?.strike_diff);
    if (cachedDiff > 0) return cachedDiff;
    const threadDiff = Number((editThread?.settings as Record<string, any> | undefined)?.strike_diff);
    if (threadDiff > 0) return threadDiff;
    return 1;
  }, [activeSymbolName, editThread, findCachedSymbol]);

  // ── Schema ────────────────────────────────────────────────────────────────
  const exchangeOptions = useMemo(
    () => categories.map((c: string) => ({ label: c, value: c })),
    [categories],
  );
  const strategyOptions = useMemo(
    () => strategies.map((s) => ({ label: s.display_name || s.name, value: String(s.id) })),
    [strategies],
  );
  const brokerOptions = useMemo(
    () =>
      brokerAccounts.map((b) => ({
        label: `${b.name} (${b.params?.client_id ?? "—"})`,
        value: b.id ?? b._id ?? "",
      })),
    [brokerAccounts],
  );

  const schema = useMemo(() => {
    if (!strategyName) return null;
    return getSchemaForStrategy(
      strategyName,
      strategyOptions,
      brokerOptions,
      exchangeOptions,
      isEdit,
      strikeDiff,
    );
  }, [strategyName, strategyOptions, brokerOptions, exchangeOptions, isEdit, strikeDiff]);

  // ── Edit defaults ─────────────────────────────────────────────────────────
  const editDefaultValues = useMemo((): FormValues | undefined => {
    if (!isEdit || !editThread) return undefined;
    const s = editThread.settings as Record<string, any>;
    if (!s) return undefined;
    const sym = s.symbol ?? {};
    // web_main_list returns settings flat under editThread.settings; support s.app fallback as well
    const app = s.app ?? s;
    const days: string[] = Array.isArray(app.days)
      ? app.days.map((d: string) => d.toUpperCase())
      : [];

    return {
      // Symbol
      watcherExchange: sym.exchange ?? "",
      watcherSegment: sym.segment ?? s.segment ?? "",
      watcherSymbol: sym.trading_symbol ?? sym.name ?? "",
      entrySide: app.entry_side ?? app.straddle_type ?? "buy",
      // Time
      entryTime: app.entry_time ?? app.start_time ?? "09:20",
      exitTime: app.exit_time ?? app.end_time ?? "15:15",
      bufferTime: app.buffer_time ?? "15:00",
      // Trade
      lotSize: app.lots ?? 1,
      interval: String(app.interval ?? 1),
      runMode: app.run_mode?.which ?? app.run_mode ?? "live",
      telegramSource: app.run_mode?.value?.telegram_source ?? "",
      telegramId: app.run_mode?.value?.telegram_id ?? "",
      executionType: app.trade_type ?? "mis",
      // Strike Selection
      ssSegment: app.strike_selection?.segment?.toLowerCase?.() ?? "spot",
      ssType: app.strike_selection?.type?.toLowerCase?.() ?? "default",
      ssValueCE: app.strike_selection?.value?.ce ?? 0,
      ssValuePE: app.strike_selection?.value?.pe ?? 0,
      ssValueMin: app.strike_selection?.value?.min ?? 0,
      ssValueMax: app.strike_selection?.value?.max ?? 0,
      ssValueMinLen: app.strike_selection?.value?.min_length ?? app.strike_selection?.value?.min_len ?? 0,
      ssValueMaxLen: app.strike_selection?.value?.max_length ?? app.strike_selection?.value?.max_len ?? 0,
      // Target & Combined Target
      targetState: app.tgt?.state === "enabled",
      targetType: app.tgt?.type ?? "",
      targetValueType: app.tgt?.value_type ?? "",
      targetValue: app.tgt?.value ?? 0,
      combinedTargetState: app.combined_tgt?.state === "enabled",
      combinedTargetType: app.combined_tgt?.type ?? "",
      combinedTargetValue: app.combined_tgt?.value ?? 0,
      // SL & Combined SL
      slState: app.sl?.state === "enabled",
      slType: app.sl?.type ?? "",
      slValueType: app.sl?.value_type ?? "",
      slValue: app.sl?.value ?? 0,
      slMinValue: app.sl?.min_value ?? 0,
      slMaxValue: app.sl?.max_value ?? 0,
      combinedSLState: app.combined_sl?.state === "enabled",
      combinedSLType: app.combined_sl?.type ?? "",
      combinedSLValue: app.combined_sl?.value ?? 0,
      // TSL
      tslState: app.tsl?.state === "enabled",
      tslType: app.tsl?.type ?? "",
      tslSL: app.tsl?.sl ?? 0,
      tslRange: app.tsl?.range ?? 0,
      // Re-enter
      reenterState: app.reenter?.state === "enabled",
      reenterOn: app.reenter?.on ?? "",
      reenterWhat: app.reenter?.what ?? "",
      reenterFreq: app.reenter?.freq ?? "",
      reenterCount: app.reenter?.count ?? 0,
      // Order Adjustment (ORB)
      orderAdjustmentState: app.order_adjustment?.state === "enabled",
      orderAdjustmentSlState: app.order_adjustment?.sl?.state === "enabled",
      orderAdjustmentSlType: app.order_adjustment?.sl?.type ?? "percent",
      orderAdjustmentSlValue: app.order_adjustment?.sl?.value ?? 0,
      orderAdjustmentTgtState: app.order_adjustment?.tgt?.state === "enabled",
      orderAdjustmentTgtType: app.order_adjustment?.tgt?.type ?? "percent",
      orderAdjustmentTgtValue: app.order_adjustment?.tgt?.value ?? 0,
      // Exit On
      exitOnState: app.exit_on?.state === "enabled",
      exitOnType: app.exit_on?.type ?? "",
      // Weekdays
      weekday_Monday: days.some((d) => d === "MON" || d === "MONDAY"),
      weekday_Tuesday: days.some((d) => d === "TUE" || d === "TUESDAY"),
      weekday_Wednesday: days.some((d) => d === "WED" || d === "WEDNESDAY"),
      weekday_Thursday: days.some((d) => d === "THUR" || d === "THU" || d === "THURSDAY"),
      weekday_Friday: days.some((d) => d === "FRI" || d === "FRIDAY"),
      weekday_Saturday: days.some((d) => d === "SAT" || d === "SATURDAY"),
    };
  }, [isEdit, editThread]);

  // ── Cross-field sync (Exit On, ORB Strike/SL, Order Adjustment, symbol) ───
  const handleWatchChange = useCallback(
    (values: FormValues, setValue: UseFormSetValue<FormValues>, changedName?: string) => {
      if (changedName === "watcherSymbol") {
        setActiveSymbolName(String(values.watcherSymbol ?? ""));
      }

      if (changedName === "ssSegment") {
        const seg = String(values.ssSegment ?? "spot");
        const curType = String(values.ssType ?? "");
        if (seg === "spot" && curType !== "default" && curType !== "premium") {
          setValue("ssType", "default");
        } else if (seg === "options" && (curType === "default" || curType === "premium" || !curType)) {
          setValue("ssType", "close_above");
        }
      }

      if (changedName === "entrySide" && strategyName === "orb_v1") {
        const side = String(values.entrySide ?? "buy");
        const curType = String(values.ssType ?? "");
        if (values.ssSegment === "options") {
          if (side === "sell" && curType.startsWith("high_")) {
            setValue("ssType", curType.replace("high_", "low_"));
          } else if (side === "buy" && curType.startsWith("low_")) {
            setValue("ssType", curType.replace("low_", "high_"));
          }
        }
        const curSl = String(values.slType ?? "");
        if (side === "sell" && curSl.endsWith("_low")) {
          setValue("slType", curSl.replace("_low", "_high"));
        } else if (side === "buy" && curSl.endsWith("_high")) {
          setValue("slType", curSl.replace("_high", "_low"));
        }
      }

      if (changedName === "targetState" || changedName === "slState") {
        const hasTgt = !!values.targetState;
        const hasSl = !!values.slState;
        const exitOnState = !!values.exitOnState;
        const exitOnType = String(values.exitOnType ?? "");

        if (!hasTgt && !hasSl) {
          if (exitOnState) setValue("exitOnState", false);
          if (exitOnType) setValue("exitOnType", "");
        } else if (!hasSl && (exitOnType === "sl" || exitOnType === "both")) {
          if (exitOnState) setValue("exitOnState", false);
          setValue("exitOnType", "");
        } else if (!hasTgt && (exitOnType === "tgt" || exitOnType === "both")) {
          if (exitOnState) setValue("exitOnState", false);
          setValue("exitOnType", "");
        }

        if ((!hasTgt || !hasSl) && values.orderAdjustmentState) {
          setValue("orderAdjustmentState", false);
        }
      }
    },
    [strategyName],
  );

  // ── Submit ────────────────────────────────────────────────────────────────
  const addThreadMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const cachedSym = findCachedSymbol(String(values.watcherSymbol ?? ""));
      const existingSym = (editThread?.settings as Record<string, any> | undefined)?.symbol as
        | Record<string, unknown>
        | undefined;
      const symbolForPayload =
        cachedSym ??
        (existingSym &&
        (existingSym.trading_symbol === values.watcherSymbol ||
          existingSym.name === values.watcherSymbol)
          ? existingSym
          : null);

      const payload = formValuesToThreadSettings(
        values,
        String(selectedStrategyId),
        String(selectedBrokerId),
        userId,
        symbolForPayload,
        strategyName,
      );
      (payload as Record<string, unknown>).status = enabled ? "enabled" : "disabled";
      if (addFeedBrokerId) {
        (payload as Record<string, unknown>).feed_ba = addFeedBrokerId;
      }
      (payload as Record<string, unknown>).script =
        (isEdit ? editThread?.script : selectedStrategy?.script) ?? "internal";
      (payload as Record<string, unknown>).script_details =
        (isEdit ? editThread?.script_details : selectedStrategy?.script_details) ?? {};

      if (isEdit && editThread) {
        const tid = (editThread.id as string) ?? (editThread._id as string);
        return threadApi.update({ tid, ...payload });
      }
      return threadApi.add(payload);
    },
    onSuccess: () => {
      notify.success(isEdit ? "Strategy updated successfully" : "Strategy added successfully");
      onOpenChange(false);
      setAddStrategyId("");
      setAddBrokerId("");
      setAddFeedBrokerId("");
      setEnabled(false);
      qc.invalidateQueries({ queryKey: ["threads", userId] });
    },
    onError: () => {
      notify.error(isEdit ? "Failed to update strategy" : "Failed to add strategy");
    },
  });

  const isLoading = strategiesLoading || brokersLoading;

  // In edit mode, show form once strategy is resolved (even if broker still loading).
  // In add mode, require both selectors to be chosen before showing the form.
  const showForm = isEdit
    ? !!schema && !!selectedStrategyId
    : !!schema && !!selectedStrategyId && !!selectedBrokerId;

  // ── Render ─────────────────────────────────────────────────────────────────
  const STRATEGY_FORM_ID = "strategy-settings-form";

  return (
    <Dialog open={open} onOpenChange={(o) => !addThreadMutation.isPending && onOpenChange(o)}>
      <DialogContent className="flex flex-col gap-0 p-0 w-screen h-[100dvh] max-w-none rounded-none sm:rounded-lg sm:w-[95vw] sm:h-auto sm:max-h-[92vh] sm:max-w-3xl md:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl overflow-hidden">
        {/* ── Sticky Header ──────────────────────────────────────────────── */}
        <div className="shrink-0 border-b bg-background px-4 pt-3.5 pb-3 sm:px-6 sm:pt-4 space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between gap-2 pr-8">
            <DialogHeader className="text-left space-y-0">
              <DialogTitle className="text-base sm:text-lg">
                {isEdit ? "Edit Strategy" : "Add Strategy"}
              </DialogTitle>
            </DialogHeader>

            {/* Enabled toggle — sits cleanly in title bar across all screen sizes */}
            {!isLoading && (
              <div
                className={cn(
                  "flex items-center gap-2 shrink-0 rounded-full border px-2.5 py-1 transition-colors",
                  enabled
                    ? "border-primary/40 bg-primary/10"
                    : "border-border bg-muted/40",
                )}
              >
                <Switch
                  checked={enabled}
                  onCheckedChange={setEnabled}
                  id="strategy-enabled"
                />
                <label
                  htmlFor="strategy-enabled"
                  className={cn(
                    "text-xs font-medium cursor-pointer select-none",
                    enabled ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {enabled ? "Enabled" : "Disabled"}
                </label>
              </div>
            )}
          </div>

          {!isLoading && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 items-end">
              {/* Strategy selector — disabled in edit (can't change strategy type) */}
              <div className="space-y-1 min-w-0">
                <Label className="text-xs">Strategy</Label>
                <Select
                  value={String(selectedStrategyId)}
                  onValueChange={isEdit ? undefined : setAddStrategyId}
                  disabled={isEdit}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="Select strategy">
                      {selectedStrategy
                        ? selectedStrategy.display_name || selectedStrategy.name
                        : "Select strategy"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {strategies.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.display_name || s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Broker selector — always enabled in both add and edit */}
              <div className="space-y-1 min-w-0">
                <Label className="text-xs">Broker Account</Label>
                {brokerAccounts.length === 0 ? (
                  <p className="text-sm text-muted-foreground pt-1">
                    No broker accounts configured.
                  </p>
                ) : (
                  <Select
                    value={String(selectedBrokerId)}
                    onValueChange={isEdit ? setAddBrokerId : setAddBrokerId}
                    disabled={!isEdit && !selectedStrategyId}
                  >
                    <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                      <SelectValue placeholder="Select broker">
                        {selectedBrokerId
                          ? (() => {
                              const ba = brokerAccounts.find(
                                (b) => String(b.id ?? b._id) === String(selectedBrokerId),
                              );
                              return ba
                                ? `${ba.name} (${ba.params?.client_id ?? "—"})`
                                : "Select broker";
                            })()
                          : "Select broker"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {brokerAccounts.map((b) => (
                        <SelectItem
                          key={b.id ?? b._id}
                          value={String(b.id ?? b._id ?? "")}
                        >
                          {b.name} ({String(b.params?.client_id ?? "—")})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Optional Feed Account selector (3-tier waterfall; excludes zerodha_local) */}
              <div className="space-y-1 min-w-0">
                <Label className="text-xs">Feed Account (Optional)</Label>
                <Select
                  value={addFeedBrokerId || "__auto__"}
                  onValueChange={(v) => setAddFeedBrokerId(v === "__auto__" ? "" : v)}
                  disabled={!isEdit && !selectedStrategyId}
                >
                  <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue placeholder="Auto (Broker / Common Feed)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__auto__">Auto (Broker / Common Feed)</SelectItem>
                    {brokerAccounts
                      .filter(
                        (b) =>
                          String(b.name || "").toLowerCase() !== "zerodha_local" &&
                          String((b as any).api_name || "").toLowerCase() !== "zerodha_local",
                      )
                      .map((b) => (
                        <SelectItem
                          key={`feed-${b.id ?? b._id}`}
                          value={String(b.id ?? b._id ?? "")}
                        >
                          {b.name} ({String(b.params?.client_id ?? "—")})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>

        {/* ── Scrollable Body ────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : showForm ? (
            <DynamicForm
              schema={schema!}
              defaultValues={editDefaultValues}
              onSubmit={(values) => addThreadMutation.mutate(values)}
              submitLabel={isEdit ? "Save Changes" : "Add Strategy"}
              isSubmitting={addThreadMutation.isPending}
              layout="grid"
              defaultExpandAll
              hideSubmit
              formId={STRATEGY_FORM_ID}
              onWatchChange={handleWatchChange}
            />
          ) : (
            <div className="text-center py-8 text-sm text-muted-foreground">
              {!selectedStrategyId
                ? "Select a strategy to see configuration options."
                : !selectedBrokerId
                  ? "Select a broker account to continue."
                  : "Loading configuration…"}
            </div>
          )}
        </div>

        {/* ── Sticky Footer ──────────────────────────────────────────────── */}
        <div className="shrink-0 border-t bg-muted/30 px-4 py-3 sm:px-6 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={addThreadMutation.isPending}
          >
            Cancel
          </Button>
          {showForm && (
            <Button
              type="submit"
              form={STRATEGY_FORM_ID}
              disabled={addThreadMutation.isPending}
            >
              {addThreadMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {isEdit ? "Save Changes" : "Add Strategy"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
