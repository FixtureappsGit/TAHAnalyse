/**
 * Feed Recorder API — Django backend (faqApi).
 */

import { faqApi } from "./clients";
import { apiRequest } from "./helper";
import { CONSTANTS } from "@/lib/constants";

export interface StrategyRecordingPreset {
  code: string;
  label: string;
  category: string;
  symbols: string[];
  extra_tokens: string[];
  atm_range: number;
  enable_gl_scan: boolean;
  start_time: string;
  end_time: string;
  description: string;
}

export interface MergedRecordingSuggestion {
  strategies: string[];
  symbols: string[];
  extra_tokens: string[];
  atm_range: number;
  enable_gl_scan: boolean;
  start_time: string;
  end_time: string;
  notes: string[];
}

export interface FeedRecorderPresetsResponse {
  presets: StrategyRecordingPreset[];
  suggestion: MergedRecordingSuggestion;
  preview_dates: string[];
  feed_status: {
    reachable: boolean;
    url: string;
    error?: string;
    hub?: {
      channels?: Record<string, unknown[]>;
      active_tokens?: Record<string, string[]>;
      last_updated_ts?: number;
    };
  };
  feed_accounts: {
    id: number;
    name: string;
    api_name: string;
    priority: number;
    server_name: string;
  }[];
  defaults: {
    feed_ws_url: string;
    feed_rest_url: string;
    contracts_url: string;
    dataset_root: string;
  };
}

export interface FeedRecordingSchedule {
  id: number;
  name: string;
  strategies: string[];
  symbols: string[];
  extra_tokens: string[];
  atm_range: number;
  broker_name: string;
  enable_gl_scan: boolean;
  start_time: string;
  end_time: string;
  days_requested: number;
  scheduled_dates: string[];
  feed_ws_url: string;
  feed_rest_url: string;
  is_active: boolean;
  created_at: string | null;
}

export interface FeedRecordingRun {
  id: number;
  schedule_id: number | null;
  trade_date: string;
  strategies: string[];
  symbols: string[];
  extra_tokens: string[];
  atm_range: number;
  broker_name: string;
  enable_gl_scan: boolean;
  start_time: string;
  end_time: string;
  feed_ws_url: string;
  feed_rest_url: string;
  trigger_mode: "manual" | "scheduled";
  status: "queued" | "running" | "stopping" | "completed" | "stopped" | "failed" | "cancelled";
  pid: number | null;
  output_dir: string;
  log_file: string;
  ticks_recorded: number;
  summary: Record<string, unknown>;
  error_message: string;
  started_at: string | null;
  finished_at: string | null;
  created_at: string | null;
  replay_cli: string;
}

export interface RecordedDatasetDay {
  date: string;
  path: string;
  file_count: number;
  total_size_bytes: number;
  total_size_human: string;
  files: { name: string; size_bytes: number; size_human: string }[];
  summary: Record<string, unknown>;
  replay_cli: string;
}

export interface FeedRecordingConfigPayload {
  name?: string;
  strategies: string[];
  symbols: string[];
  extra_tokens: string[];
  atm_range: number;
  broker_name: string;
  enable_gl_scan: boolean;
  start_time: string;
  end_time: string;
  feed_ws_url?: string;
  feed_rest_url?: string;
}

export const feedRecorderApi = {
  getPresets: (params?: { strategies?: string; days?: number; include_today?: boolean }) =>
    apiRequest<FeedRecorderPresetsResponse>({
      url: CONSTANTS.API.FEED_RECORDER.PRESETS,
      params: params ?? {},
      client: faqApi,
    }),

  listSchedules: () =>
    apiRequest<{ schedules: FeedRecordingSchedule[] }>({
      url: CONSTANTS.API.FEED_RECORDER.SCHEDULES,
      params: {},
      client: faqApi,
    }),

  createSchedule: (payload: FeedRecordingConfigPayload & { days: number; include_today: boolean }) =>
    apiRequest<{ schedule: FeedRecordingSchedule; runs: FeedRecordingRun[] }>({
      method: "post",
      url: CONSTANTS.API.FEED_RECORDER.SCHEDULE_CREATE,
      data: payload,
      client: faqApi,
    }),

  cancelSchedule: (scheduleId: number) =>
    apiRequest<{ schedule: FeedRecordingSchedule; cancelled_runs: number }>({
      method: "post",
      url: CONSTANTS.API.FEED_RECORDER.SCHEDULE_CANCEL,
      data: { schedule_id: scheduleId },
      client: faqApi,
    }),

  startManualRun: (payload: FeedRecordingConfigPayload) =>
    apiRequest<{ run: FeedRecordingRun }>({
      method: "post",
      url: CONSTANTS.API.FEED_RECORDER.RUN_START,
      data: payload,
      client: faqApi,
    }),

  stopRun: (runId: number) =>
    apiRequest<{ run: FeedRecordingRun }>({
      method: "post",
      url: CONSTANTS.API.FEED_RECORDER.RUN_STOP,
      data: { run_id: runId },
      client: faqApi,
    }),

  listRuns: (limit = 50) =>
    apiRequest<{ runs: FeedRecordingRun[] }>({
      url: CONSTANTS.API.FEED_RECORDER.RUNS,
      params: { limit },
      client: faqApi,
    }),

  getRunLogs: (runId: number, tail = 250) =>
    apiRequest<{ run_id: number; status: string; log_file: string; exists: boolean; lines: string[] }>({
      url: CONSTANTS.API.FEED_RECORDER.RUN_LOGS,
      params: { run_id: runId, tail },
      client: faqApi,
    }),

  listDatasets: () =>
    apiRequest<{ dataset_root: string; datasets: RecordedDatasetDay[] }>({
      url: CONSTANTS.API.FEED_RECORDER.DATASETS,
      params: {},
      client: faqApi,
    }),

  deleteDataset: (date: string) =>
    apiRequest<{ deleted: string }>({
      method: "post",
      url: CONSTANTS.API.FEED_RECORDER.DATASET_DELETE,
      data: { date },
      client: faqApi,
    }),
};
