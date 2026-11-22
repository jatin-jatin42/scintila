export enum Opcode {
  CONTINUATION = 0x0,
  TEXT = 0x1,
  BINARY = 0x2,
  CLOSE = 0x8,
  PING = 0x9,
  PONG = 0xa,
}

export type FrameDirection = "client_to_server" | "server_to_client";

export interface Frame {
  id: string;
  session_id: string;
  direction: FrameDirection;
  opcode: Opcode;
  fin: boolean;
  masked: boolean;
  payload_length: number;
  payload_text?: string;
  timestamp: string;
}

export interface SessionLifecycleEvent {
  session_id: string;
  client_ip?: string;
  client_port?: number;
  target_url?: string;
  subprotocol?: string | null;
  started_at?: string;
  duration_ms?: number;
  frames_c2s?: number;
  frames_s2c?: number;
  bytes_transferred?: number;
  close_code?: number | null;
}
