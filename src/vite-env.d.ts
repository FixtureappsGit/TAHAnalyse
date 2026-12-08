/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BASE_URL: string;
  readonly VITE_CONT_BASE_URL: string;
  readonly VITE_FEED_BASE_URL: string;
  readonly VITE_FEED_SOCK_URL: string;
  readonly VITE_ORDER_BASE_URL: string;
  readonly VITE_REPORT_BASE_URL: string;
  readonly VITE_APP_NAME: string;
  readonly VITE_ENV: "development" | "production";
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
