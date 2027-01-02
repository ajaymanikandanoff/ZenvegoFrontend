/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
  readonly VITE_TRACKING_API_URL?: string;
  readonly VITE_MAPS_ENABLE_DYNAMIC_JS?: string;
  readonly VITE_MAPS_MAX_SESSION_DYNAMIC_LOADS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
