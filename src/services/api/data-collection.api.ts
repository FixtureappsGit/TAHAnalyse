/**
 * Data Collection API — Django backend (faqApi).
 */

import { faqApi } from "./clients";
import { apiRequest } from "./helper";
import { CONSTANTS } from "@/lib/constants";

export interface DcArchiveEntry {
  archived_at?: string;
  zip_path?: string;
  status?: string;
  zip_exists?: boolean;
  zip_size_bytes?: number;
  zip_size_human?: string;
  data_dir_exists?: boolean;
  data_size_bytes?: number;
  data_size_human?: string;
}

export interface DcArchiveStateResponse {
  cutoff: string | null;
  last_saturday: string | null;
  last_inode_alert: string | null;
  archived: Record<string, DcArchiveEntry>;
}

export interface DcDateStorageRow {
  date: string;
  folder: string;
  data_dir_exists: boolean;
  size_bytes: number;
  size_human: string;
  file_count: number;
  in_qd: boolean;
  archived: boolean;
  archived_at: string | null;
  zip_path: string;
  zip_exists: boolean;
  zip_size_bytes: number;
  zip_size_human: string;
}

export interface DcStorageStatsResponse {
  data_dir: string;
  backup_dir: string;
  total_data_bytes: number;
  total_data_human: string;
  total_files: number;
  total_date_dirs: number;
  disk: {
    total_human?: string;
    used_human?: string;
    free_human?: string;
    used_percent?: number;
  };
  inode: {
    total?: number;
    used?: number;
    free?: number;
    used_percent?: number;
  };
  cutoff: string | null;
  last_saturday: string | null;
  dates: DcDateStorageRow[];
  calculated_at?: string | null;
  calculating?: boolean;
}

export interface DcMastersStatus {
  exists: boolean;
  path: string;
  size_bytes: number;
  size_human: string;
  modified_at: string | null;
  row_count: number;
}

export interface DcWorkflowEvent {
  timestamp: string;
  source: string;
  file: string;
  level: string;
  message: string;
}

export interface DcLogFileItem {
  name: string;
  rel_path: string;
  size_bytes: number;
  size_human: string;
  modified_at: string;
  date: string | null;
  archived: boolean;
  deletable: boolean;
}

export interface DcLogsResponse {
  events: DcWorkflowEvent[];
  files: DcLogFileItem[];
  selected_file: string;
  tail: string[];
}

export const dataCollectionApi = {
  getCategories: () =>
    apiRequest<{ categories: { index: string; display_name: string }[] }>({
      url: CONSTANTS.API.DATA_COLLECTION.LIST_CATEGORIES,
      params: {},
      client: faqApi,
    }),

  runData: (dt: string, index: string) =>
    apiRequest({ url: CONSTANTS.API.DATA_COLLECTION.RUN_DATA, params: { dt, index }, client: faqApi }),

  stopData: () =>
    apiRequest({ url: CONSTANTS.API.DATA_COLLECTION.STOP_DATA, params: {}, client: faqApi }),

  checkDataRunStatus: () =>
    apiRequest<{ status: string }>({ url: CONSTANTS.API.DATA_COLLECTION.CHECK_DATA_RUN_STATUS, params: {}, client: faqApi }),

  checkDataStatus: (dt: string, index: string) =>
    apiRequest<{ result: { data: Record<string, { "1m": string; "1d": string }> } }>({
      url: CONSTANTS.API.DATA_COLLECTION.CHECK_DATA_STATUS,
      params: { dt, index },
      client: faqApi,
    }),

  splitCategories: (dt: string) =>
    apiRequest<{ result: { status: string } }>({
      url: CONSTANTS.API.DATA_COLLECTION.SPLIT_CATEGORY,
      params: { dt },
      client: faqApi,
    }),

  archieveData: (dt: string) =>
    apiRequest({ url: CONSTANTS.API.DATA_COLLECTION.ARCHIEVE_DATA, params: { dt }, client: faqApi }),

  stopArchieveData: () =>
    apiRequest({ url: CONSTANTS.API.DATA_COLLECTION.STOP_ARCHIEVE_DATA, params: {}, client: faqApi }),

  archieveDataRunStatus: () =>
    apiRequest<{ status: string; batch?: { running?: boolean; current?: string | null; completed?: unknown[]; failed?: unknown[] } }>({
      url: CONSTANTS.API.DATA_COLLECTION.ARCHIEVE_DATA_RUN_STATUS,
      params: {},
      client: faqApi,
    }),

  getQdDates: () =>
    apiRequest<{ dates: string[]; q_state: Record<string, unknown> }>({
      url: CONSTANTS.API.DATA_COLLECTION.QD_LIST,
      params: {},
      client: faqApi,
    }),

  updateQdDates: (payload: { op: "add" | "edit" | "delete" | "replace"; date?: string; old_date?: string; new_date?: string; dates?: string[] }) =>
    apiRequest<{ dates: string[] }>({
      method: "post",
      url: CONSTANTS.API.DATA_COLLECTION.QD_UPDATE,
      data: payload,
      client: faqApi,
    }),

  getArchiveState: () =>
    apiRequest<DcArchiveStateResponse>({
      url: CONSTANTS.API.DATA_COLLECTION.ARCHIVE_STATE,
      params: {},
      client: faqApi,
    }),

  updateArchiveState: (payload: Record<string, unknown>) =>
    apiRequest<DcArchiveStateResponse>({
      method: "post",
      url: CONSTANTS.API.DATA_COLLECTION.ARCHIVE_STATE_UPDATE,
      data: payload,
      client: faqApi,
    }),

  archiveDates: (dates: string[], moveToBackup = true) =>
    apiRequest<{ status: string; dates: string[] }>({
      method: "post",
      url: CONSTANTS.API.DATA_COLLECTION.ARCHIVE_DATES,
      data: { dates, move_to_backup: moveToBackup },
      client: faqApi,
    }),

  deleteArchivedData: (dates: string[]) =>
    apiRequest<{ deleted: { date: string; freed_human: string }[]; blocked: { date: string; reason: string }[]; freed_human: string }>({
      method: "post",
      url: CONSTANTS.API.DATA_COLLECTION.ARCHIVE_DELETE,
      data: { dates },
      client: faqApi,
    }),

  getMastersStatus: () =>
    apiRequest<DcMastersStatus>({
      url: CONSTANTS.API.DATA_COLLECTION.MASTERS_STATUS,
      params: {},
      client: faqApi,
    }),

  generateMasters: () =>
    apiRequest<{ status: string; masters: DcMastersStatus; output: string }>({
      method: "post",
      url: CONSTANTS.API.DATA_COLLECTION.MASTERS_GENERATE,
      data: {},
      client: faqApi,
    }),

  getStorageStats: () =>
    apiRequest<DcStorageStatsResponse>({
      url: CONSTANTS.API.DATA_COLLECTION.STORAGE_STATS,
      params: {},
      client: faqApi,
    }),

  getWorkflowLogs: (params?: { log_file?: string; limit?: number; tail?: number }) =>
    apiRequest<DcLogsResponse>({
      url: CONSTANTS.API.DATA_COLLECTION.WORKFLOW_LOGS,
      params: params ?? {},
      client: faqApi,
    }),

  deleteArchivedLogs: (dates?: string[]) =>
    apiRequest<{ deleted_files: string[]; skipped: unknown[]; freed_human: string }>({
      method: "post",
      url: CONSTANTS.API.DATA_COLLECTION.DELETE_ARCHIVED_LOGS,
      data: dates ? { dates } : {},
      client: faqApi,
    }),

  validateToken: (token?: string, date?: string) =>
    apiRequest<{ valid: boolean; status_code: number; date: string; message: string }>({
      method: "post",
      url: CONSTANTS.API.DATA_COLLECTION.VALIDATE_TOKEN,
      data: { ...(token ? { token } : {}), ...(date ? { date } : {}) },
      client: faqApi,
    }),
};
