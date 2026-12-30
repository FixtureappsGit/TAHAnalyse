/**
 * Channel API — Django backend.
 * Ported from AlgoHopperBot ChannelService.
 *
 * Key: getChannelList, startStopChannel, switchChannel, setServerFeedMode
 * use a DYNAMIC server URL (the selected server's api_url), not the default faqApi base.
 * getConnectionDetails and getServerList use faqApi (default base).
 */

import axios from "axios";
import { faqApi } from "./clients";
import { apiRequest } from "./helper";
import { getAccessToken } from "@/lib/token";
import { CONSTANTS } from "@/lib/constants";

export interface ChannelServer {
  server_name: string;
  api_url: string;
  socket_url?: string;
  test_mode?: number;
  feed_mode?: number;
  feed_last_updated_dt?: number;
  server_status?: string;
}

export interface Channel {
  id?: string;
  account_id?: string;
  client_id?: string;
  broker_name: string;
  api_name?: string;
  priority?: number;
  server_name?: string;
  channel_status: string;
  login_status: string;
  socket_state?: number;
  tokens_count?: number;
  slot_ids?: string[];
}

export interface ChannelListResponse {
  channel_list: Channel[];
  feed_mode?: number;
  last_updated_ts?: number;
  last_updated_iso?: string;
}

/** Create a one-off Axios instance for a specific server's api_url */
function serverClient(apiUrl: string) {
  const normalizedUrl = apiUrl.replace(/\/+$/, "");
  const client = axios.create({ baseURL: normalizedUrl, timeout: 20_000 });
  client.interceptors.request.use((config) => {
    const token = getAccessToken();
    if (token && config.headers) {
      config.headers["Authorization"] = `Bearer ${token}`;
    }
    return config;
  });
  return client;
}

export const channelApi = {
  getServerList: () =>
    apiRequest<{ server_list: ChannelServer[]; count?: number }>({
      url: CONSTANTS.API.CHANNEL.SERVER_LIST,
      client: faqApi,
    }),

  getChannelList: (apiUrl: string) =>
    serverClient(apiUrl)
      .get<ChannelListResponse>(CONSTANTS.API.CHANNEL.LIST)
      .then((res) => res.data),

  setServerFeedMode: (mode: boolean, apiUrl: string) =>
    serverClient(apiUrl)
      .put(`${CONSTANTS.API.CHANNEL.MODE}${mode ? 1 : 0}`)
      .then((res) => res.data),

  switchChannel: (bname: string, apiUrl: string, accountId?: string) =>
    serverClient(apiUrl)
      .get(CONSTANTS.API.CHANNEL.SWITCH, {
        params: accountId ? { bname, account_id: accountId } : { bname },
      })
      .then((res) => res.data),

  startStopChannel: (bname: string, action: "start" | "stop" | "restart", apiUrl: string, accountId?: string) =>
    serverClient(apiUrl)
      .get(CONSTANTS.API.CHANNEL.START_STOP, {
        params: accountId ? { bname, action, account_id: accountId } : { bname, action },
      })
      .then((res) => res.data),

  getConnectionDetails: () =>
    apiRequest({ url: CONSTANTS.API.CHANNEL.CONN_DETAILS, client: faqApi }),
};
