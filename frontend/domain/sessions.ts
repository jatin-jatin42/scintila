export type SessionStatus = "active" | "closed" | "aborted" | "zombie";

export interface SessionSummary {
  id: string;
  client_ip: string;
  client_port: number;
  target_url: string;
  subprotocol: string | null;
  status: SessionStatus;
  started_at: string;
  ended_at: string | null;
  duration_ms: number | null;
  frames_c2s: number;
  frames_s2c: number;
  bytes_transferred: number;
  close_code: number | null;
  is_recorded: boolean;
}

export interface HistoricalFrame {
  id: string;
  sequence_num: number;
  direction: "client_to_server" | "server_to_client";
  opcode: number;
  fin: boolean;
  payload_length: number;
  payload_text: string | null;
  payload_json?: Record<string, any> | null;
  delta_ms: number;
  frame_timestamp: string;
}
