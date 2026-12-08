// ── Broker Account (baccount/*) ───────────────────────────────────────────────

export interface BrokerAccount {
  _id: string;
  id: string;
  name: string;
  api_name: string;
  /** params JSON — contains client_id, app_id, etc. */
  params: Record<string, unknown>;
  state: "active" | "inactive";
  subscription_upto: string;
}

export interface AddBrokerDTO {
  name: string;
  client_id: string;
  bname: string;
  api_key?: string;
  api_secret?: string;
  acc_id?: string;
}

export interface UpdateBrokerDTO extends AddBrokerDTO {
  id: string;
}

export interface ConnectBrokerDTO {
  id: string;
  bname: string;
}
