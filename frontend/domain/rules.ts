export type ChaosAction =
  | "delay"
  | "drop"
  | "corrupt"
  | "zombie"
  | "heartbeat_drop"
  | "fragment";

export type RuleDirection = "client_to_server" | "server_to_client" | "both";

export interface ChaosRule {
  id: string;
  action: ChaosAction;
  direction: RuleDirection;
  duration_ms: number;
  target_opcode?: number | null;
  enabled: boolean;
}
