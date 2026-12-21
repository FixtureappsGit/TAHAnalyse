/**
 * Strategy form schemas for the DynamicForm system.
 *
 * Each strategy type (LSS_V1, ORB_V1) defines a FormSchema with sections
 * matching the old Angular details-modal component layout.
 *
 * The form uses flat field names (e.g. "targetState", "slType").
 * On submit, `formValuesToThreadSettings()` transforms the flat values
 * into the nested settings JSON structure the backend expects.
 *
 * Ported from AlgoHopperBot strategies/StrategyFactory + LSS_V1.ts + ORB_V1.ts
 */

import { FormSchema, FormValues } from "@/workspaces/shared/dynamic-form/types";
import { CONSTANTS } from "./constants";

// ── Shared option lists ───────────────────────────────────────────────────────

const VALUE_TYPES = [
  { label: "Points", value: "pts" },
  { label: "Percent", value: "percent" },
];

const ENTRY_SIDES = [
  { label: "Buy", value: "buy" },
  { label: "Sell", value: "sell" },
];

const RUN_MODES = [
  { label: "Live", value: "live" },
  { label: "Dryrun", value: "dry_run" },
];

const ORB_RUN_MODES = [
  { label: "Live", value: "live" },
  { label: "Dryrun", value: "dry_run" },
  { label: "Paper", value: "paper" },
];

const ORB_TGT_TYPES = [
  { label: "Standard", value: "standard" },
  { label: "Candle Length", value: "candle_length" },
];

const ORB_SL_BUY_TYPES = [
  { label: "Standard", value: "standard" },
  { label: "Candle Low", value: "candle_low" },
  { label: "Candle Length", value: "candle_length" },
  { label: "Min(Low)", value: "min_low" },
  { label: "Max(Low)", value: "max_low" },
  { label: "MinMax(Low)", value: "min_max_low" },
];

const ORB_SL_SELL_TYPES = [
  { label: "Standard", value: "standard" },
  { label: "Candle High", value: "candle_high" },
  { label: "Candle Length", value: "candle_length" },
  { label: "Min(High)", value: "min_high" },
  { label: "Max(High)", value: "max_high" },
  { label: "MinMax(High)", value: "min_max_high" },
];

const ORB_SS_SEGMENTS = [
  { label: "Spot", value: "spot" },
  { label: "Options", value: "options" },
];

const ORB_SS_SPOT_TYPES = [
  { label: "ATM", value: "default" },
  { label: "Premium", value: "premium" },
];

const ORB_SS_OPTIONS_BUY_TYPES = [
  { label: "Close Above", value: "close_above" },
  { label: "Close Below", value: "close_below" },
  { label: "Close Range", value: "close_range" },
  { label: "High Above", value: "high_above" },
  { label: "High Below", value: "high_below" },
  { label: "High Range", value: "high_range" },
];

const ORB_SS_OPTIONS_SELL_TYPES = [
  { label: "Close Above", value: "close_above" },
  { label: "Close Below", value: "close_below" },
  { label: "Close Range", value: "close_range" },
  { label: "Low Above", value: "low_above" },
  { label: "Low Below", value: "low_below" },
  { label: "Low Range", value: "low_range" },
];

const ORB_RANGE_TYPES = new Set(["close_range", "high_range", "low_range"]);
const ORB_SL_MIN_TYPES = new Set(["min_low", "min_max_low", "min_high", "min_max_high"]);
const ORB_SL_MAX_TYPES = new Set(["max_low", "min_max_low", "max_high", "min_max_high"]);

const EXECUTION_TYPES = [
  { label: "Intraday (MIS)", value: "mis" },
  { label: "Carry Forward (NRML)", value: "nrml" },
];

const REENTER_ON_OPTIONS = [
  { label: "Both", value: "both" },
  { label: "SL", value: "sl" },
  { label: "Target", value: "tgt" },
];

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

// ── Symbol section (shared) ──────────────────────────────────────────────────
// All three dropdowns use live API endpoints with cascading params:
//   Exchange → GET /api/symbol/exchanges/           (no params)
//   Segment  → GET /api/symbol/segments/?exchange=X  (needs exchange)
//   Symbol   → GET /api/symbols/?exchange=X&segment=Y (needs both)
//
// In EDIT mode: exchange and segment are disabled (locked) — after a thread
// is created, only the symbol can be changed, not the exchange/segment.

function symbolSection(isEdit: boolean = false): FormSchema["sections"][0] {
  const symbolDisabled = isEdit; // lock exchange+segment in edit mode
  return {
    id: "symbol",
    title: "Symbol Configuration",
    column: 1,
    fields: [
      {
        name: "watcherExchange",
        label: "Exchange",
        type: "select",
        required: true,
        disabled: symbolDisabled,
        options_source: {
          api: "symbol/exchanges/",
          labelKey: "__self__",   // response is { exchanges: ["NSE","NFO",...] }
          valueKey: "__self__",
        },
      },
      {
        name: "watcherSegment",
        label: "Segment",
        type: "select",
        required: true,
        disabled: symbolDisabled,
        options_source: {
          api: "symbol/segments/",
          params: { exchange: "$watcherExchange" },
          labelKey: "__self__",   // response is { segments: ["SPOT","FUT",...] }
          valueKey: "__self__",
        },
      },
      {
        name: "watcherSymbol",
        label: "Symbol",
        type: "select",
        required: true,
        options_source: {
          api: "symbols/",
          params: { exchange: "$watcherExchange", segment: "$watcherSegment" },
          labelKey: "trading_symbol",   // response is { symbols: [{trading_symbol,...}] }
          valueKey: "trading_symbol",
        },
      },
      {
        name: "entrySide",
        label: "Entry Side",
        type: "select",
        required: true,
        options: ENTRY_SIDES,
      },
    ],
  };
}

// ── Time section ─────────────────────────────────────────────────────────────

function timeSection(includeBuffer: boolean = false): FormSchema["sections"][0] {
  const fields: FormSchema["sections"][0]["fields"] = [
    {
      name: "entryTime",
      label: includeBuffer ? "Entry From" : "Entry Time",
      type: "text",
      required: true,
      placeholder: "HH:MM",
      defaultValue: "09:20",
    },
    {
      name: "exitTime",
      label: "Exit Time",
      type: "text",
      required: true,
      placeholder: "HH:MM",
      defaultValue: "15:15",
    },
  ];
  if (includeBuffer) {
    fields.splice(1, 0, {
      name: "bufferTime",
      label: "Buffer / Entry To",
      type: "text",
      required: true,
      placeholder: "HH:MM",
      defaultValue: "15:00",
    });
  }
  return { id: "time", title: "Time Configuration", column: 1, fields };
}

// ── Trade config section ──────────────────────────────────────────────────────

const lssTradeSection: FormSchema["sections"][0] = {
  id: "trade",
  title: "Trade Configuration",
  column: 2,
  fields: [
    {
      name: "lotSize",
      label: "Lot Size",
      type: "number",
      required: true,
      min: 1,
      defaultValue: 1,
    },
    {
      name: "interval",
      label: "Interval",
      type: "select",
      required: true,
      options: CONSTANTS.INTERVALS.map((i) => ({
        label: i.name,
        value: String(i.id),
      })),
      defaultValue: "1",
    },
    {
      name: "runMode",
      label: "Run Mode",
      type: "select",
      required: true,
      options: RUN_MODES,
      defaultValue: "live",
    },
  ],
};

const orbTradeSection: FormSchema["sections"][0] = {
  id: "trade",
  title: "Trade Configuration",
  column: 2,
  fields: [
    {
      name: "lotSize",
      label: "Lot Size",
      type: "number",
      required: true,
      min: 1,
      defaultValue: 1,
    },
    {
      name: "interval",
      label: "Interval",
      type: "select",
      required: true,
      options: CONSTANTS.INTERVALS.map((i) => ({
        label: i.name,
        value: String(i.id),
      })),
      defaultValue: "1",
    },
    {
      name: "runMode",
      label: "Run Mode",
      type: "select",
      required: true,
      options: ORB_RUN_MODES,
      defaultValue: "live",
    },
    {
      name: "telegramId",
      label: "Telegram ID",
      type: "text",
      placeholder: "Enter Telegram ID (for paper mode alerts)",
      description: "Required when Run Mode is Paper — alerts are sent via Telegram",
    },
  ],
};

// ── Order placement section ───────────────────────────────────────────────────

const lssOrderSection: FormSchema["sections"][0] = {
  id: "order",
  title: "Order Placement",
  column: 2,
  fields: [
    {
      name: "executionType",
      label: "Execution Type",
      type: "select",
      required: true,
      options: EXECUTION_TYPES,
      defaultValue: "mis",
      className: "sm:col-span-2",
    },
  ],
};

// ── Target section (LSS_V1) ──────────────────────────────────────────────────

const lssTargetSection: FormSchema["sections"][0] = {
  id: "target",
  title: "Target",
  column: 3,
  resolveActiveBadge: (v) => !!(v.targetState || v.combinedTargetState),
  fields: [
    {
      name: "targetState",
      label: "Enable Leg Target",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "targetType",
      label: "Target Type",
      type: "select",
      options: VALUE_TYPES,
      resolveProps: (v) => ({ disabled: !v.targetState }),
      customValidate: (val, all) =>
        all.targetState && !val ? "Target Type is required" : null,
    },
    {
      name: "targetValue",
      label: "Target Value",
      type: "number",
      min: 0,
      resolveProps: (v) => ({ disabled: !v.targetState }),
      customValidate: (val, all) =>
        all.targetState && (!val || Number(val) <= 0)
          ? "Target Value must be > 0"
          : null,
    },
    {
      name: "combinedTargetState",
      label: "Enable Combined Target (CE+PE)",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "combinedTargetType",
      label: "Combined Target Type",
      type: "select",
      options: VALUE_TYPES,
      resolveProps: (v) => ({ disabled: !v.combinedTargetState }),
      customValidate: (val, all) =>
        all.combinedTargetState && !val ? "Combined Target Type is required" : null,
    },
    {
      name: "combinedTargetValue",
      label: "Combined Target Value",
      type: "number",
      min: 0,
      resolveProps: (v) => ({ disabled: !v.combinedTargetState }),
      customValidate: (val, all) =>
        all.combinedTargetState && (!val || Number(val) <= 0)
          ? "Combined Target Value must be > 0"
          : null,
    },
  ],
};

// ── Target section (ORB_V1) ──────────────────────────────────────────────────

const orbTargetSection: FormSchema["sections"][0] = {
  id: "target",
  title: "Target",
  column: 3,
  toggleField: "targetState",
  fields: [
    {
      name: "targetState",
      label: "Enable Target",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "targetType",
      label: "Target Type",
      type: "select",
      options: ORB_TGT_TYPES,
      defaultValue: "standard",
      customValidate: (val, all) =>
        all.targetState && !val ? "Target Type is required" : null,
    },
    {
      name: "targetValueType",
      label: "Value Type",
      type: "select",
      options: VALUE_TYPES,
      defaultValue: "percent",
      customValidate: (val, all) =>
        all.targetState && !val ? "Value Type is required" : null,
    },
    {
      name: "targetValue",
      label: "Target Value",
      type: "number",
      min: 0,
      step: 0.1,
      className: "sm:col-span-2",
      customValidate: (val, all) =>
        all.targetState && (!val || Number(val) <= 0)
          ? "Target Value must be > 0"
          : null,
    },
  ],
};

// ── Stop Loss section (LSS_V1) ────────────────────────────────────────────────

const lssSlSection: FormSchema["sections"][0] = {
  id: "sl",
  title: "Stop Loss",
  column: 3,
  resolveActiveBadge: (v) => !!(v.slState || v.combinedSLState),
  fields: [
    {
      name: "slState",
      label: "Enable Leg Stop Loss",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "slType",
      label: "SL Type",
      type: "select",
      options: VALUE_TYPES,
      resolveProps: (v) => ({ disabled: !v.slState }),
      customValidate: (val, all) =>
        all.slState && !val ? "SL Type is required" : null,
    },
    {
      name: "slValue",
      label: "SL Value",
      type: "number",
      min: 0,
      resolveProps: (v) => ({ disabled: !v.slState }),
      customValidate: (val, all) =>
        all.slState && (!val || Number(val) <= 0)
          ? "SL Value must be > 0"
          : null,
    },
    {
      name: "combinedSLState",
      label: "Enable Combined SL (CE+PE)",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "combinedSLType",
      label: "Combined SL Type",
      type: "select",
      options: VALUE_TYPES,
      resolveProps: (v) => ({ disabled: !v.combinedSLState }),
      customValidate: (val, all) =>
        all.combinedSLState && !val ? "Combined SL Type is required" : null,
    },
    {
      name: "combinedSLValue",
      label: "Combined SL Value",
      type: "number",
      min: 0,
      resolveProps: (v) => ({ disabled: !v.combinedSLState }),
      customValidate: (val, all) =>
        all.combinedSLState && (!val || Number(val) <= 0)
          ? "Combined SL Value must be > 0"
          : null,
    },
  ],
};

// ── Stop Loss section (ORB_V1) ───────────────────────────────────────────────

const orbSlSection: FormSchema["sections"][0] = {
  id: "sl",
  title: "Stop Loss",
  column: 3,
  toggleField: "slState",
  fields: [
    {
      name: "slState",
      label: "Enable Stop Loss",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "slType",
      label: "SL Type",
      type: "select",
      options: ORB_SL_BUY_TYPES,
      defaultValue: "standard",
      resolveProps: (v) => ({
        options: v.entrySide === "sell" ? ORB_SL_SELL_TYPES : ORB_SL_BUY_TYPES,
      }),
      customValidate: (val, all) =>
        all.slState && !val ? "SL Type is required" : null,
    },
    {
      name: "slValueType",
      label: "Value Type",
      type: "select",
      options: VALUE_TYPES,
      defaultValue: "percent",
      customValidate: (val, all) =>
        all.slState && !val ? "Value Type is required" : null,
    },
    {
      name: "slValue",
      label: "SL Value",
      type: "number",
      min: 0,
      step: 0.1,
      className: "sm:col-span-2",
      resolveProps: (v) => ({
        min: v.slType === "standard" ? 1 : 0,
      }),
      customValidate: (val, all) => {
        if (!all.slState) return null;
        const minReq = all.slType === "standard" ? 1 : 0;
        const num = Number(val);
        if (val === "" || val === undefined || val === null || Number.isNaN(num) || num < minReq) {
          return minReq > 0 ? "SL Value must be >= 1" : "SL Value must be >= 0";
        }
        return null;
      },
    },
    {
      name: "slMinValue",
      label: "SL Min Value",
      type: "number",
      min: 0,
      step: 0.1,
      resolveProps: (v) => ({
        disabled: !v.slState || !ORB_SL_MIN_TYPES.has(String(v.slType ?? "")),
      }),
      customValidate: (val, all) => {
        if (!all.slState || !ORB_SL_MIN_TYPES.has(String(all.slType ?? ""))) return null;
        const num = Number(val);
        if (val === "" || val === undefined || val === null || Number.isNaN(num) || num < 0) {
          return "SL Min Value must be >= 0";
        }
        return null;
      },
    },
    {
      name: "slMaxValue",
      label: "SL Max Value",
      type: "number",
      min: 0,
      step: 0.1,
      resolveProps: (v) => ({
        disabled: !v.slState || !ORB_SL_MAX_TYPES.has(String(v.slType ?? "")),
      }),
      customValidate: (val, all) => {
        if (!all.slState || !ORB_SL_MAX_TYPES.has(String(all.slType ?? ""))) return null;
        const num = Number(val);
        if (val === "" || val === undefined || val === null || Number.isNaN(num) || num < 0) {
          return "SL Max Value must be >= 0";
        }
        return null;
      },
    },
  ],
};

// ── Trailing SL section (shared) ─────────────────────────────────────────────

const tslSection: FormSchema["sections"][0] = {
  id: "tsl",
  title: "Trailing Stop Loss",
  column: 3,
  toggleField: "tslState",
  fields: [
    {
      name: "tslState",
      label: "Enable Trailing SL",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "tslType",
      label: "TSL Type",
      type: "select",
      options: VALUE_TYPES,
    },
    {
      name: "tslSL",
      label: "TSL Value",
      type: "number",
      min: 0,
    },
    {
      name: "tslRange",
      label: "TSL Range",
      type: "number",
      min: 0,
    },
  ],
};

// ── Strike selection section (LSS_V1) ─────────────────────────────────────────

function lssStrikeSelectionSection(strikeDiff: number = 1): FormSchema["sections"][0] {
  const safeDiff = strikeDiff > 0 ? strikeDiff : 1;
  const atmMin = -(safeDiff * 50);
  const atmMax = safeDiff * 50;

  const validateLeg = (leg: "CE" | "PE") => (val: unknown, all: FormValues) => {
    const num = Number(val);
    const isEmpty =
      val === "" || val === undefined || val === null || Number.isNaN(num);
    if (all.ssType === "premium") {
      if (isEmpty || num < 1 || num > 3000) {
        return `Enter proper ${leg} premium (1–3000)`;
      }
      return null;
    }
    if (isEmpty) {
      return `Enter ${leg} ATM difference (0 for ATM)`;
    }
    if (num < atmMin || num > atmMax) {
      return `${leg} ATM diff must be between ${atmMin} and ${atmMax}`;
    }
    if (safeDiff > 1 && num % safeDiff !== 0) {
      return `${leg} value must be a multiple of ${safeDiff}`;
    }
    return null;
  };

  return {
    id: "strike-selection",
    title: "Strike Selection",
    column: 2,
    fields: [
      {
        name: "ssType",
        label: "Strike Selection Type",
        type: "select",
        options: [
          { label: "ATM", value: "default" },
          { label: "Premium", value: "premium" },
        ],
        defaultValue: "default",
        className: "sm:col-span-2",
      },
      {
        name: "ssValueCE",
        label: "CE ATM Diff",
        type: "number",
        defaultValue: 0,
        resolveProps: (v) =>
          v.ssType === "premium"
            ? {
                label: "CE Premium",
                min: 1,
                max: 3000,
                step: 1,
                placeholder: "1 - 3000",
                description: "Target CE premium (1–3000)",
              }
            : {
                label: "CE ATM Diff",
                min: atmMin,
                max: atmMax,
                step: safeDiff,
                placeholder: safeDiff > 1 ? `0, ±${safeDiff}...` : "0",
                description:
                  safeDiff > 1
                    ? `ATM offset (multiple of ${safeDiff})`
                    : "ATM strike offset",
              },
        customValidate: validateLeg("CE"),
      },
      {
        name: "ssValuePE",
        label: "PE ATM Diff",
        type: "number",
        defaultValue: 0,
        resolveProps: (v) =>
          v.ssType === "premium"
            ? {
                label: "PE Premium",
                min: 1,
                max: 3000,
                step: 1,
                placeholder: "1 - 3000",
                description: "Target PE premium (1–3000)",
              }
            : {
                label: "PE ATM Diff",
                min: atmMin,
                max: atmMax,
                step: safeDiff,
                placeholder: safeDiff > 1 ? `0, ±${safeDiff}...` : "0",
                description:
                  safeDiff > 1
                    ? `ATM offset (multiple of ${safeDiff})`
                    : "ATM strike offset",
              },
        customValidate: validateLeg("PE"),
      },
    ],
  };
}

// ── Strike selection section (ORB_V1) ─────────────────────────────────────────

function orbStrikeSelectionSection(strikeDiff: number = 1): FormSchema["sections"][0] {
  const safeDiff = strikeDiff > 0 ? strikeDiff : 1;
  const atmMin = -(safeDiff * 50);
  const atmMax = safeDiff * 50;

  return {
    id: "strike-selection",
    title: "Strike Selection",
    column: 2,
    fields: [
      {
        name: "ssSegment",
        label: "Strike Segment",
        type: "select",
        options: ORB_SS_SEGMENTS,
        defaultValue: "spot",
      },
      {
        name: "ssType",
        label: "Strike Selection Type",
        type: "select",
        options: ORB_SS_SPOT_TYPES,
        defaultValue: "default",
        resolveProps: (v) => ({
          options:
            v.ssSegment === "options"
              ? v.entrySide === "sell"
                ? ORB_SS_OPTIONS_SELL_TYPES
                : ORB_SS_OPTIONS_BUY_TYPES
              : ORB_SS_SPOT_TYPES,
        }),
      },
      {
        name: "ssValueMin",
        label: "ATM Diff",
        type: "number",
        defaultValue: 0,
        resolveProps: (v) => {
          if (v.ssSegment === "options") {
            const isRange = ORB_RANGE_TYPES.has(String(v.ssType ?? ""));
            return {
              label: isRange ? "Min Value" : "Premium",
              min: 1,
              max: 3000,
              step: 1,
              placeholder: "1 - 3000",
            };
          }
          if (v.ssType === "premium") {
            return {
              label: "Premium",
              min: 1,
              max: 3000,
              step: 1,
              placeholder: "1 - 3000",
            };
          }
          return {
            label: "ATM Diff",
            min: atmMin,
            max: atmMax,
            step: safeDiff,
            placeholder: safeDiff > 1 ? `0, ±${safeDiff}...` : "0",
            description:
              safeDiff > 1
                ? `ATM offset (multiple of ${safeDiff})`
                : "ATM strike offset",
          };
        },
        customValidate: (val, all) => {
          const num = Number(val);
          const isEmpty =
            val === "" || val === undefined || val === null || Number.isNaN(num);
          if (all.ssSegment === "options" || all.ssType === "premium") {
            if (isEmpty || num < 1 || num > 3000) {
              const isRange =
                all.ssSegment === "options" &&
                ORB_RANGE_TYPES.has(String(all.ssType ?? ""));
              return isRange ? "Enter proper min value (1–3000)" : "Enter proper premium (1–3000)";
            }
            return null;
          }
          if (isEmpty) return "Enter ATM difference (0 for ATM)";
          if (num < atmMin || num > atmMax) {
            return `ATM diff must be between ${atmMin} and ${atmMax}`;
          }
          if (safeDiff > 1 && num % safeDiff !== 0) {
            return `Must be a multiple of ${safeDiff}`;
          }
          return null;
        },
      },
      {
        name: "ssValueMax",
        label: "Max Value",
        type: "number",
        defaultValue: 0,
        resolveProps: (v) => ({
          disabled: !(
            v.ssSegment === "options" && ORB_RANGE_TYPES.has(String(v.ssType ?? ""))
          ),
          min: 1,
          max: 3000,
          step: 1,
          placeholder: "1 - 3000",
        }),
        customValidate: (val, all) => {
          const isRange =
            all.ssSegment === "options" &&
            ORB_RANGE_TYPES.has(String(all.ssType ?? ""));
          if (!isRange) return null;
          const num = Number(val);
          if (val === "" || val === undefined || val === null || Number.isNaN(num) || num < 1 || num > 3000) {
            return "Enter proper max value (1–3000)";
          }
          if (num <= Number(all.ssValueMin ?? 0)) {
            return "Max Value must be greater than Min Value";
          }
          return null;
        },
      },
      {
        name: "ssValueMinLen",
        label: "Min Length",
        type: "number",
        defaultValue: 0,
        resolveProps: (v) => ({
          disabled: v.ssSegment !== "options",
          min: 0,
          max: 3000,
          step: 1,
        }),
      },
      {
        name: "ssValueMaxLen",
        label: "Max Length",
        type: "number",
        defaultValue: 0,
        resolveProps: (v) => ({
          disabled: v.ssSegment !== "options",
          min: 0,
          max: 3000,
          step: 1,
        }),
        customValidate: (val, all) => {
          if (all.ssSegment !== "options") return null;
          const minLen = Number(all.ssValueMinLen ?? 0);
          const maxLen = Number(val ?? 0);
          if (minLen > 0 && maxLen > 0 && maxLen < minLen) {
            return "Max Length must be >= Min Length";
          }
          return null;
        },
      },
    ],
  };
}

// ── Re-enter section (LSS_V1) ──────────────────────────────────────────────────

const lssReenterSection: FormSchema["sections"][0] = {
  id: "reenter",
  title: "Re-enter",
  column: 3,
  toggleField: "reenterState",
  fields: [
    {
      name: "reenterState",
      label: "Enable Re-enter",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "reenterOn",
      label: "Re-enter On",
      type: "select",
      options: REENTER_ON_OPTIONS,
    },
    {
      name: "reenterCount",
      label: "Re-enter Count",
      type: "number",
      min: -1,
      max: 100,
      defaultValue: 0,
      description: "-1 for unlimited",
    },
  ],
};

// ── Exit On section (LSS_V1) ──────────────────────────────────────────────────

const lssExitOnSection: FormSchema["sections"][0] = {
  id: "exit-on",
  title: "Exit On",
  column: 3,
  toggleField: "exitOnState",
  resolveToggleDisabled: (v) => !v.targetState && !v.slState,
  fields: [
    {
      name: "exitOnState",
      label: "Enable Exit On",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "exitOnType",
      label: "Exit On",
      type: "select",
      options: REENTER_ON_OPTIONS,
      className: "sm:col-span-2",
      resolveProps: (v) => {
        const opts: { label: string; value: string }[] = [];
        if (v.targetState && v.slState) {
          opts.push({ label: "Both", value: "both" });
        }
        if (v.slState) {
          opts.push({ label: "SL", value: "sl" });
        }
        if (v.targetState) {
          opts.push({ label: "Target", value: "tgt" });
        }
        return {
          options: opts,
          description:
            !v.targetState && !v.slState
              ? "Enable Leg Target or Leg Stop Loss first"
              : undefined,
        };
      },
      customValidate: (val, all) =>
        all.exitOnState && !["both", "sl", "tgt"].includes(String(val ?? ""))
          ? "Select Exit On option or disable Exit On"
          : null,
    },
  ],
};

// ── Re-enter section (ORB_V1) ──────────────────────────────────────────────────

const orbReenterSection: FormSchema["sections"][0] = {
  id: "reenter",
  title: "Re-enter",
  column: 3,
  toggleField: "reenterState",
  fields: [
    {
      name: "reenterState",
      label: "Enable Re-enter",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "reenterOn",
      label: "Re-enter On",
      type: "select",
      options: REENTER_ON_OPTIONS,
    },
    {
      name: "reenterWhat",
      label: "Re-enter What",
      type: "select",
      options: [
        { label: "Other Leg", value: "other_leg" },
        { label: "Same Leg", value: "same_leg" },
        { label: "Both Legs", value: "both_legs" },
      ],
    },
    {
      name: "reenterFreq",
      label: "Re-enter Frequency",
      type: "select",
      options: [
        { label: "Per Leg", value: "per_leg" },
        { label: "Both Legs", value: "both_legs" },
      ],
    },
    {
      name: "reenterCount",
      label: "Re-enter Count",
      type: "number",
      min: -1,
      max: 100,
      defaultValue: 0,
      description: "-1 for unlimited",
    },
  ],
};

// ── Order adjustment section (ORB_V1 only) ────────────────────────────────────

const orderAdjustmentSection: FormSchema["sections"][0] = {
  id: "order-adjustment",
  title: "Order Adjustment",
  column: 3,
  toggleField: "orderAdjustmentState",
  resolveToggleDisabled: (v) => !v.targetState || !v.slState,
  fields: [
    {
      name: "orderAdjustmentState",
      label: "Enable Order Adjustment",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "orderAdjustmentSlState",
      label: "Enable SL Adjustment",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "orderAdjustmentSlType",
      label: "SL Adjustment Type",
      type: "select",
      options: VALUE_TYPES,
      defaultValue: "percent",
      resolveProps: (v) => ({
        disabled: !v.orderAdjustmentState || !v.orderAdjustmentSlState,
      }),
      customValidate: (val, all) =>
        all.orderAdjustmentState && all.orderAdjustmentSlState && !val
          ? "SL Adjustment Type is required"
          : null,
    },
    {
      name: "orderAdjustmentSlValue",
      label: "SL Adjustment Value",
      type: "number",
      min: 0,
      step: 0.1,
      resolveProps: (v) => ({
        disabled: !v.orderAdjustmentState || !v.orderAdjustmentSlState,
      }),
      customValidate: (val, all) =>
        all.orderAdjustmentState &&
        all.orderAdjustmentSlState &&
        (!val || Number(val) <= 0)
          ? "SL Adjustment Value must be > 0"
          : null,
    },
    {
      name: "orderAdjustmentTgtState",
      label: "Enable Target Adjustment",
      type: "boolean",
      defaultValue: false,
    },
    {
      name: "orderAdjustmentTgtType",
      label: "Target Adjustment Type",
      type: "select",
      options: VALUE_TYPES,
      defaultValue: "percent",
      resolveProps: (v) => ({
        disabled: !v.orderAdjustmentState || !v.orderAdjustmentTgtState,
      }),
      customValidate: (val, all) =>
        all.orderAdjustmentState && all.orderAdjustmentTgtState && !val
          ? "Target Adjustment Type is required"
          : null,
    },
    {
      name: "orderAdjustmentTgtValue",
      label: "Target Adjustment Value",
      type: "number",
      min: 0,
      step: 0.1,
      resolveProps: (v) => ({
        disabled: !v.orderAdjustmentState || !v.orderAdjustmentTgtState,
      }),
      customValidate: (val, all) =>
        all.orderAdjustmentState &&
        all.orderAdjustmentTgtState &&
        (!val || Number(val) <= 0)
          ? "Target Adjustment Value must be > 0"
          : null,
    },
  ],
};

// ── Weekdays section (shared) ─────────────────────────────────────────────────

function weekdaysSection(): FormSchema["sections"][0] {
  return {
    id: "weekdays",
    title: "Active Days",
    column: 1,
    layout: "pills",
    fields: WEEKDAYS.map((day) => ({
      name: `weekday_${day}`,
      label: day,
      shortLabel: day.slice(0, 3),
      variant: "pill",
      type: "boolean",
      defaultValue: true,
    })),
  };
}

// ── Full schemas ─────────────────────────────────────────────────────────────
// Note: Strategy, Broker, and Enabled are handled by the modal's own selectors
// and toggle — NOT included in the DynamicForm schema.
// Exchange/Segment/Symbol use options_source for live cascading API calls.

export function getLssV1Schema(
  _strategies: { label: string; value: string }[],
  _brokers: { label: string; value: string }[],
  _exchanges: { label: string; value: string }[],
  isEdit: boolean = false,
  strikeDiff: number = 1,
): FormSchema {
  return {
    sections: [
      symbolSection(isEdit),
      timeSection(false),
      lssTradeSection,
      lssOrderSection,
      lssTargetSection,
      lssSlSection,
      tslSection,
      lssStrikeSelectionSection(strikeDiff),
      lssReenterSection,
      lssExitOnSection,
      weekdaysSection(),
    ],
  };
}

export function getOrbV1Schema(
  _strategies: { label: string; value: string }[],
  _brokers: { label: string; value: string }[],
  _exchanges: { label: string; value: string }[],
  isEdit: boolean = false,
  strikeDiff: number = 1,
): FormSchema {
  return {
    sections: [
      symbolSection(isEdit),
      timeSection(true),  // ORB has buffer time
      orbTradeSection,
      lssOrderSection,
      orbTargetSection,
      orbSlSection,
      tslSection,
      orbStrikeSelectionSection(strikeDiff),
      orbReenterSection,
      orderAdjustmentSection,  // ORB only
      weekdaysSection(),
    ],
  };
}

// ── Get schema by strategy name ────────────────────────────────────────────────

export function getSchemaForStrategy(
  strategyName: string,
  strategies: { label: string; value: string }[],
  brokers: { label: string; value: string }[],
  exchanges: { label: string; value: string }[],
  isEdit: boolean = false,
  strikeDiff: number = 1,
): FormSchema | null {
  const name = strategyName?.toLowerCase();
  if (["lss", "lss_v1", "lss_v2", "adj_lss", "adj_lss_v1", "ml", "ml_v1_2"].includes(name)) {
    return getLssV1Schema(strategies, brokers, exchanges, isEdit, strikeDiff);
  }
  if (["orb", "orb_v1", "dow", "dow_v1", "hlb", "hlb_v1", "hlb_v2", "ma_crossover", "ma_crossover_v1", "rbnd", "rbnd_v1", "manual_opt_buy", "mnul_opt_buy_v1", "gl", "gl_v1"].includes(name)) {
    return getOrbV1Schema(strategies, brokers, exchanges, isEdit, strikeDiff);
  }
  return null;
}

// ── Transform flat form values → backend settings JSON ─────────────────────────

export function formValuesToThreadSettings(
  values: FormValues,
  strategyId: string,
  brokerId: string,
  userId: string,
  symbolObj?: Record<string, unknown> | null,
  strategyName?: string,
): Record<string, unknown> {
  const weekdayMap: Record<string, string> = {
    Monday: "MON",
    Tuesday: "TUE",
    Wednesday: "WED",
    Thursday: "THUR",
    Friday: "FRI",
    Saturday: "SAT",
  };

  const selectedDays = WEEKDAYS
    .filter((day) => values[`weekday_${day}`])
    .map((day) => weekdayMap[day]);

  const enabled = (v: unknown) => (v ? "enabled" : "disabled");

  const intervalId = Number(values.interval ?? 1);
  const matchedInterval = CONSTANTS.INTERVALS.find((i) => i.id === intervalId);
  const timeframeStr = matchedInterval?.name ?? `${intervalId}m`;

  const resolvedSymbol = symbolObj
    ? { ...symbolObj }
    : {
        exchange: values.watcherExchange,
        segment: values.watcherSegment,
        name: values.watcherSymbol,
        trading_symbol: values.watcherSymbol,
        tradingsymbol: {
          zerodha: values.watcherSymbol,
        },
      };

  const isOrb = strategyName?.toLowerCase() === "orb_v1" || values.ssSegment !== undefined;

  if (isOrb) {
    return {
      strategy: strategyId,
      ba: brokerId,
      user: userId,
      settings: {
        category: values.watcherExchange,
        segment: values.watcherSegment,
        symbol: resolvedSymbol,
        start_time: values.entryTime,
        end_time: values.exitTime,
        buffer_time: values.bufferTime,
        lots: Number(values.lotSize ?? 1),
        interval: intervalId,
        timeframe: timeframeStr,
        run_mode: {
          which: values.runMode ?? "live",
          value: {
            telegram_source: "telegram",
            telegram_id: values.telegramId ?? "",
          },
        },
        trade_type: values.executionType ?? "mis",
        entry_side: values.entrySide,
        days: selectedDays,
        strike_selection: {
          segment: values.ssSegment ?? "spot",
          type: values.ssType ?? "default",
          value: {
            min: Number(values.ssValueMin ?? 0),
            max: Number(values.ssValueMax ?? 0),
            min_length: Number(values.ssValueMinLen ?? 0),
            max_length: Number(values.ssValueMaxLen ?? 0),
          },
        },
        tgt: {
          state: enabled(values.targetState),
          type: values.targetType ?? "",
          value_type: values.targetValueType ?? "",
          value: Number(values.targetValue ?? 0),
        },
        sl: {
          state: enabled(values.slState),
          type: values.slType ?? "",
          value_type: values.slValueType ?? "",
          value: Number(values.slValue ?? 0),
          min_value: Number(values.slMinValue ?? 0),
          max_value: Number(values.slMaxValue ?? 0),
        },
        tsl: {
          state: enabled(values.tslState),
          type: values.tslType ?? "",
          sl: Number(values.tslSL ?? 0),
          range: Number(values.tslRange ?? 0),
        },
        reenter: {
          state: enabled(values.reenterState),
          on: values.reenterOn ?? "",
          what: values.reenterWhat ?? "",
          freq: values.reenterFreq ?? "",
          count: Number(values.reenterCount ?? 0),
        },
        order_adjustment: {
          state: enabled(values.orderAdjustmentState),
          sl: {
            state: enabled(values.orderAdjustmentSlState),
            type: values.orderAdjustmentSlType ?? "",
            value: Number(values.orderAdjustmentSlValue ?? 0),
          },
          tgt: {
            state: enabled(values.orderAdjustmentTgtState),
            type: values.orderAdjustmentTgtType ?? "",
            value: Number(values.orderAdjustmentTgtValue ?? 0),
          },
        },
      },
    };
  }

  return {
    strategy: strategyId,
    ba: brokerId,
    user: userId,
    settings: {
      category: values.watcherExchange,
      segment: values.watcherSegment,
      symbol: resolvedSymbol,
      start_time: values.entryTime,
      end_time: values.exitTime,
      buffer_time: values.bufferTime,
      lots: Number(values.lotSize ?? 1),
      interval: intervalId,
      timeframe: timeframeStr,
      run_mode: values.runMode ?? "live",
      trade_type: values.executionType ?? "mis",
      straddle_type: values.entrySide,
      entry_side: values.entrySide,
      days: selectedDays,
      strike_selection: {
        type: values.ssType ?? "default",
        value: {
          ce: Number(values.ssValueCE ?? 0),
          pe: Number(values.ssValuePE ?? 0),
        },
      },
      tgt: {
        state: enabled(values.targetState),
        type: values.targetType ?? "",
        value: Number(values.targetValue ?? 0),
      },
      combined_tgt: {
        state: enabled(values.combinedTargetState),
        type: values.combinedTargetType ?? "",
        value: Number(values.combinedTargetValue ?? 0),
      },
      sl: {
        state: enabled(values.slState),
        type: values.slType ?? "",
        value: Number(values.slValue ?? 0),
      },
      combined_sl: {
        state: enabled(values.combinedSLState),
        type: values.combinedSLType ?? "",
        value: Number(values.combinedSLValue ?? 0),
      },
      tsl: {
        state: enabled(values.tslState),
        type: values.tslType ?? "",
        sl: Number(values.tslSL ?? 0),
        range: Number(values.tslRange ?? 0),
      },
      reenter: {
        state: enabled(values.reenterState),
        on: values.reenterOn ?? "",
        what: values.reenterWhat ?? "",
        freq: values.reenterFreq ?? "",
        count: Number(values.reenterCount ?? 0),
      },
      exit_on: {
        state: enabled(values.exitOnState),
        type: values.exitOnState ? (values.exitOnType ?? "") : "",
      },
    },
  };
}
