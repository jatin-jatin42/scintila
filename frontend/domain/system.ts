export interface SystemStatus {
  status: string;
  uptime_seconds: number;
  proxy_port: number;
  target_ws_url: string;
  active_connections: number;
  db_size_bytes: number;
  db_size_pretty: string;
  total_sessions: number;
  total_frames: number;
  total_rules: number;
  total_anomalies: number;
  spooler_queue_size: number;
  spooler_batch_size: number;
  spooler_flush_interval_ms: number;
  redact_sensitive_data: boolean;
  record_all_sessions: boolean;
  timestamp: string;
}

export interface SettingItem {
  key: string;
  value: any;
  raw_value: string;
  value_type: "string" | "int" | "bool" | "json";
  category: "proxy" | "security" | "spooler" | "network";
  description: string | null;
  updated_at: string | null;
}

export interface SystemSettingsResponse {
  settings: SettingItem[];
  flat: {
    target_ws_url?: string;
    proxy_port?: number;
    max_frame_size?: number;
    max_handshake_size?: number;
    redact_sensitive_data?: boolean;
    record_all_sessions?: boolean;
    spooler_batch_size?: number;
    spooler_flush_interval_ms?: number;
    spooler_max_queue_size?: number;
    max_delay_queue_size?: number;
    [key: string]: any;
  };
}
