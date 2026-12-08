// ── Symbols / Contracts ───────────────────────────────────────────────────────

export interface Exchange {
  id: string;
  name: string;
}

export interface Segment {
  id: string;
  name: string;
}

export interface TradingSymbol {
  id: string;
  name: string;
  trading_symbol: string;
}

export interface SymbolsQueryDTO {
  exchange?: string;
  segment?: string;
}
