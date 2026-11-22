export interface AnomalyRecord {
  id: string;
  session_id: string;
  anomaly_type: string;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  suggested_action: string | null;
  created_at: string;
}

export interface DiagnosticsSummary {
  status: string;
  active_anomalies: number;
  recent_frame_count: number;
  recommendations: string[];
  anomalies?: AnomalyRecord[];
}
