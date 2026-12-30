/**
 * App & Contracts API — quant/contracts FastAPI service (contApi -> /qcont_api/).
 */

import { contApi } from "./clients";
import { apiRequest } from "./helper";
import { CONSTANTS } from "@/lib/constants";

export interface ContractMasterFileInfo {
  name: string;
  label: string;
  exists: boolean;
  size_bytes: number;
  size_human: string;
  modified_iso: string;
  row_count: number | null;
}

export interface ContractBrokerAccount {
  id?: number;
  name: string;
  client_id: string;
  api_key: string;
  proxy: string;
  auto_login: boolean;
  has_api_key: boolean;
  has_api_secret: boolean;
  has_password: boolean;
  has_totp_secret: boolean;
  has_access_token: boolean;
  login_status: string;
  login_error: string;
}

export interface AppStateResponse {
  cache_init: number; // 1 = loaded, -1 = syncing, 0 = not loaded
  feed_user_status: number; // 1 = connected, 0 = not connected
  contract_lu?: string;
  last_dt?: string;
  run_again?: boolean;
  last_error?: string;
  contracts_dir?: string;
  assets_dir?: string;
  log_dir?: string;
  assets_ok?: boolean;
  asset_checks?: Record<string, boolean>;
  loaded?: {
    zcontracts: number;
    ab_contracts: number;
    angel_contracts: number;
    merged_contracts: number;
    instruments_cache: number;
  };
  files?: ContractMasterFileInfo[];
  accounts?: ContractBrokerAccount[];
}

export interface ContractInstrumentSearchResult {
  instruments: Array<{
    instrument_type: string;
    segment: string;
    name: string;
    tradingsymbol: Record<string, string>;
    expiry_date: string;
    expiry_type: string;
    exchange: string;
    strike_price: number | string;
    option_type: string;
    lot_size: number | string;
    token: Record<string, number | string>;
    pip_size: number | string;
  }>;
  count: number;
}

export const appApi = {
  getAppState: () =>
    apiRequest<AppStateResponse>({
      url: CONSTANTS.API.APP.APP_STATE,
      client: contApi,
    }),

  initApp: (force: number = 1, bg: number = 0) =>
    contApi
      .get<{ cache_init: number; last_error?: string }>(CONSTANTS.API.APP.INIT_APP, {
        params: { force, bg },
        timeout: bg === 1 ? 20_000 : 120_000,
      })
      .then((r) => r.data),

  resetState: () =>
    apiRequest<{ cache_init: number; msg: string }>({
      method: "post",
      url: CONSTANTS.API.APP.RESET_STATE,
      client: contApi,
    }),

  syncContracts: (payload: {
    action: "download_broker" | "download_all" | "merge" | "reload_csvs" | "reload_db";
    broker?: string;
  }) =>
    contApi
      .post<{ action: string; msg: string; rows?: number; loaded?: string[]; instruments_cache?: number }>(
        CONSTANTS.API.APP.SYNC,
        payload,
        { timeout: 120_000 }
      )
      .then((r) => r.data),

  getLogs: (file: string = "app_logger", tail: number = 200) =>
    apiRequest<{ file: string; path: string; exists: boolean; lines: string[]; available_files: string[] }>({
      url: CONSTANTS.API.APP.LOGS,
      params: { file, tail },
      client: contApi,
    }),

  listContractAccounts: () =>
    apiRequest<{ accounts: ContractBrokerAccount[]; count: number }>({
      url: CONSTANTS.API.CONT_ACCOUNT.LIST,
      client: contApi,
    }),

  saveContractAccount: (payload: { id?: number; name: string; params: Record<string, unknown> }) =>
    apiRequest<{ account: ContractBrokerAccount; msg: string }>({
      method: "post",
      url: CONSTANTS.API.CONT_ACCOUNT.SAVE,
      data: payload,
      client: contApi,
    }),

  updateContractToken: (payload: {
    name: string;
    request_token?: string;
    auth_code?: string;
    access_token?: string;
    refresh_token?: string;
    feed_token?: string;
  }) =>
    apiRequest<{ account: ContractBrokerAccount; msg: string }>({
      method: "post",
      url: CONSTANTS.API.CONT_ACCOUNT.UPDATE_TOKEN,
      data: payload,
      client: contApi,
    }),

  getExchanges: () =>
    apiRequest<{ exchanges: string[] }>({
      url: CONSTANTS.API.CONT_INSTRUMENT.EXCHANGES,
      client: contApi,
    }),

  getSegments: (exchange?: string) =>
    apiRequest<{ segments: string[] }>({
      url: CONSTANTS.API.CONT_INSTRUMENT.SEGMENTS,
      params: exchange ? { exchange } : undefined,
      client: contApi,
    }),

  searchInstruments: (params: Record<string, string | number | undefined>) =>
    apiRequest<ContractInstrumentSearchResult>({
      url: CONSTANTS.API.CONT_INSTRUMENT.SEARCH,
      params,
      client: contApi,
    }),
};
