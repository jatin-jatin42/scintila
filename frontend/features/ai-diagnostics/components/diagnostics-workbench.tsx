"use client";

import React, { useState } from "react";
import {
  Terminal,
  Copy,
  Check,
  Zap,
  Cpu,
  Activity,
  Search,
  Trash2,
  AlertTriangle,
  Info,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DiagnosticsSummary as DiagnosticsSummaryType } from "@/domain/intelligence";
import { ChaosRule } from "@/domain/rules";
import { useStreamContext } from "@/providers/stream-provider";
import { ResizableSplitPane } from "@/components/ui/resizable-split-pane";

interface DiagnosticsWorkbenchProps {
  summary: DiagnosticsSummaryType | null;
  onApplyPresetRule?: (rule: Omit<ChaosRule, "id">) => Promise<void>;
}

export function DiagnosticsWorkbench({ summary, onApplyPresetRule }: DiagnosticsWorkbenchProps) {
  const { systemStatus, runDiagnosticsScan, clearAnomalies } = useStreamContext();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Interactive sub-tabs instead of vertical text walls
  const [leftTab, setLeftTab] = useState<"anomalies" | "recommendations">("anomalies");
  const [rightTab, setRightTab] = useState<"presets" | "cli">("presets");
  const [expandedAnomalyId, setExpandedAnomalyId] = useState<string | null>(null);
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number>(0);

  const ingressPort = systemStatus?.proxy_port || 8080;
  const wscatCmd = `npx wscat -c ws://localhost:${ingressPort}`;
  const curlCmd = `curl -s http://localhost:8000/api/v1/health`;

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleApplyPreset = async (name: string, preset: Omit<ChaosRule, "id">) => {
    if (!onApplyPresetRule) return;
    try {
      setApplying(name);
      await onApplyPresetRule(preset);
    } finally {
      setApplying(null);
    }
  };

  const handleRunScan = async () => {
    try {
      setScanning(true);
      await runDiagnosticsScan();
    } finally {
      setScanning(false);
    }
  };

  const handleClearAnomalies = async () => {
    try {
      setClearing(true);
      await clearAnomalies();
    } finally {
      setClearing(false);
    }
  };

  const presets = [
    {
      name: "P95 Downstream Drift (300ms)",
      action: "delay" as const,
      direction: "server_to_client" as const,
      duration_ms: 300,
      desc: "Simulates p95 downstream congestion on server responses.",
    },
    {
      name: "Suppressed Keep-Alive (Heartbeat Drop)",
      action: "heartbeat_drop" as const,
      direction: "both" as const,
      duration_ms: 0,
      desc: "Drops 0x9 Ping and 0xA Pong control frames.",
    },
    {
      name: "Silent Connection Blackhole",
      action: "zombie" as const,
      direction: "client_to_server" as const,
      duration_ms: 0,
      desc: "Blackholes frames silently without sending close frames to test client timeout recovery.",
    },
    {
      name: "Frame Fragmentation (128B Chunks)",
      action: "fragment" as const,
      direction: "both" as const,
      duration_ms: 0,
      desc: "Splits frames into RFC 6455 0x0 continuation chunks.",
    },
  ];

  const activePreset = presets[selectedPresetIdx] || presets[0];

  return (
    <div className="h-full w-full overflow-hidden bg-[#1e1e1e] font-mono text-xs">
      <ResizableSplitPane
        id="diagnostics"
        defaultSplit={50}
        minLeftPercent={25}
        maxLeftPercent={75}
        left={
          <div className="flex flex-col min-w-0 h-full">
            {/* Header */}
            <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
              <div className="flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5 text-[#89d185]" />
                <span className="font-semibold text-[#e0e0e0] uppercase tracking-tight text-[11px]">
                  Stream Diagnostics
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleRunScan}
                  disabled={scanning}
                  className="px-2.5 py-1 rounded-[2px] bg-[#0e639c] hover:bg-[#1177bb] text-white flex items-center gap-1.5 transition text-[10px] font-semibold"
                >
                  <Search className={`h-3 w-3 ${scanning ? "animate-spin" : ""}`} />
                  {scanning ? "Scanning..." : "Scan"}
                </button>
                {summary && summary.active_anomalies > 0 && (
                  <button
                    onClick={handleClearAnomalies}
                    disabled={clearing}
                    title="Clear All Anomalies"
                    className="p-1.5 rounded-[2px] bg-[#252526] hover:bg-[#2f1b1c] border border-[#2d2d2d] text-[#f48771] transition"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Compact Metrics Strip */}
            <div className="grid grid-cols-4 border-b border-[#2d2d2d] bg-[#141414] divide-x divide-[#2d2d2d] text-[10px] tabular-nums shrink-0">
              <div className="px-3 py-2">
                <span className="text-[#858585] block text-[9px]">ANOMALIES</span>
                <span className="text-[#cca700] font-bold text-xs">{summary?.active_anomalies ?? 0}</span>
              </div>
              <div className="px-3 py-2">
                <span className="text-[#858585] block text-[9px]">INSPECTED</span>
                <span className="text-[#9cdcfe] font-bold text-xs">{summary?.recent_frame_count ?? 0}</span>
              </div>
              <div className="px-3 py-2">
                <span className="text-[#858585] block text-[9px]">STORAGE</span>
                <span className="text-[#c586c0] font-bold text-xs">{systemStatus?.db_size_pretty || "8.0 MB"}</span>
              </div>
              <div className="px-3 py-2">
                <span className="text-[#858585] block text-[9px]">CONNS</span>
                <span className="text-[#89d185] font-bold text-xs">{systemStatus?.active_connections || 0}</span>
              </div>
            </div>

            {/* Sub-Tabs */}
            <div className="h-8 px-3 border-b border-[#2d2d2d] bg-[#181818] flex items-center gap-1 shrink-0 text-[11px]">
              <button
                onClick={() => setLeftTab("anomalies")}
                className={`px-2.5 py-1 rounded-[2px] transition ${
                  leftTab === "anomalies" ? "bg-[#252526] text-white border-b border-[#0078d4]" : "text-[#858585] hover:text-[#cccccc]"
                }`}
              >
                Anomalies ({summary?.anomalies?.length || 0})
              </button>
              <button
                onClick={() => setLeftTab("recommendations")}
                className={`px-2.5 py-1 rounded-[2px] transition ${
                  leftTab === "recommendations" ? "bg-[#252526] text-white border-b border-[#0078d4]" : "text-[#858585] hover:text-[#cccccc]"
                }`}
              >
                Heuristics ({summary?.recommendations?.length || 0})
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2 bg-[#1e1e1e]">
              {leftTab === "anomalies" && (
                (!summary?.anomalies || summary.anomalies.length === 0) ? (
                  <div className="h-full flex flex-col items-center justify-center text-[#858585] space-y-1">
                    <span className="text-[#89d185] font-semibold">NO ACTIVE ANOMALIES</span>
                    <span className="text-[10px]">Click Scan to analyze recent frames.</span>
                  </div>
                ) : (
                  summary.anomalies.map((anom) => {
                    const isExpanded = expandedAnomalyId === anom.id;
                    return (
                      <div key={anom.id} className="rounded-[2px] bg-[#181818] border border-[#2d2d2d]">
                        <button
                          onClick={() => setExpandedAnomalyId(isExpanded ? null : anom.id)}
                          className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#252526] transition"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isExpanded ? <ChevronDown className="h-3 w-3 text-[#858585] shrink-0" /> : <ChevronRight className="h-3 w-3 text-[#858585] shrink-0" />}
                            <AlertTriangle className={`h-3.5 w-3.5 shrink-0 ${anom.severity === "high" || anom.severity === "critical" ? "text-[#f48771]" : "text-[#cca700]"}`} />
                            <span className="font-semibold text-white text-[11px] truncate">{anom.title}</span>
                          </div>
                          <Badge variant={anom.severity === "high" || anom.severity === "critical" ? "danger" : "warning"}>
                            {anom.severity.toUpperCase()}
                          </Badge>
                        </button>
                        {isExpanded && (
                          <div className="px-3 pb-3 pt-1 border-t border-[#252526] space-y-2 text-[11px]">
                            <p className="text-[#858585] font-sans">{anom.description}</p>
                            {anom.suggested_action && (
                              <div className="p-2 rounded-[2px] bg-[#252526] text-[10px] text-[#9cdcfe] font-sans">
                                <strong>Remediation:</strong> {anom.suggested_action}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )
              )}

              {leftTab === "recommendations" && (
                (!summary?.recommendations || summary.recommendations.length === 0) ? (
                  <div className="h-full flex items-center justify-center text-[#858585]">
                    No recommendations recorded.
                  </div>
                ) : (
                  summary.recommendations.map((rec, i) => (
                    <div key={i} className="p-2.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] flex items-start gap-2 text-[11px] text-[#cccccc]">
                      <Info className="h-3.5 w-3.5 text-[#9cdcfe] shrink-0 mt-0.5" />
                      <span className="font-sans">{rec}</span>
                    </div>
                  ))
                )
              )}
            </div>

            {/* Footer */}
            <div className="h-9 px-3.5 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between text-[11px] text-[#858585] shrink-0">
              <span>FINDINGS: <strong className="text-[#cca700] tabular-nums">{summary?.active_anomalies ?? 0}</strong></span>
              <span className="text-[#89d185]">HEURISTICS READY</span>
            </div>
          </div>
        }
        right={
          <div className="flex flex-col min-w-0 h-full bg-[#181818]">
            {/* Header */}
            <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
              <span className="font-semibold text-[#e0e0e0] uppercase tracking-tight text-[11px]">
                Failure Presets & Probes
              </span>
              <span className="text-[10px] text-[#858585]">TOOLS</span>
            </div>

            {/* Sub-Tabs */}
            <div className="h-8 px-3 border-b border-[#2d2d2d] bg-[#181818] flex items-center gap-1 shrink-0 text-[11px]">
              <button
                onClick={() => setRightTab("presets")}
                className={`px-2.5 py-1 rounded-[2px] transition ${
                  rightTab === "presets" ? "bg-[#252526] text-[#cca700] border-b border-[#cca700]" : "text-[#858585] hover:text-[#cccccc]"
                }`}
              >
                Chaos Presets
              </button>
              <button
                onClick={() => setRightTab("cli")}
                className={`px-2.5 py-1 rounded-[2px] transition ${
                  rightTab === "cli" ? "bg-[#252526] text-[#9cdcfe] border-b border-[#9cdcfe]" : "text-[#858585] hover:text-[#cccccc]"
                }`}
              >
                CLI Probes
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {rightTab === "presets" && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-[#858585] uppercase block">Select Chaos Scenario</label>
                    <select
                      value={selectedPresetIdx}
                      onChange={(e) => setSelectedPresetIdx(parseInt(e.target.value, 10))}
                      className="w-full px-2.5 py-1.5 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-white text-[11px] font-mono focus:outline-none focus:border-[#007fd4]"
                    >
                      {presets.map((p, idx) => (
                        <option key={p.name} value={idx}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="p-3.5 rounded-[2px] bg-[#1e1e1e] border border-[#2d2d2d] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{activePreset.name}</span>
                      <Badge variant="warning">{activePreset.action.toUpperCase()}</Badge>
                    </div>
                    <p className="text-[11px] text-[#858585] font-sans">{activePreset.desc}</p>
                    <div className="text-[10px] text-[#858585] flex items-center gap-4">
                      <span>DIR: <strong className="text-[#cccccc]">{activePreset.direction}</strong></span>
                      <span>DELAY: <strong className="text-[#cccccc]">{activePreset.duration_ms}ms</strong></span>
                    </div>
                    <button
                      onClick={() =>
                        handleApplyPreset(activePreset.name, {
                          action: activePreset.action,
                          direction: activePreset.direction,
                          duration_ms: activePreset.duration_ms,
                          enabled: true,
                        })
                      }
                      disabled={applying === activePreset.name}
                      className="w-full py-1.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#cca700] text-[11px] flex items-center justify-center gap-1.5 font-semibold transition"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      {applying === activePreset.name ? "DEPLOYING..." : "INJECT PRESET"}
                    </button>
                  </div>
                </div>
              )}

              {rightTab === "cli" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-[2px] bg-[#1e1e1e] border border-[#2d2d2d] space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-[#858585]">
                      <span className="flex items-center gap-1 font-semibold text-[#cccccc]">
                        <Terminal className="h-3 w-3 text-[#9cdcfe]" />
                        WebSocket Stream
                      </span>
                      <button
                        onClick={() => copyText("wscat", wscatCmd)}
                        className="flex items-center gap-1 text-[9px] text-[#858585] hover:text-white"
                      >
                        {copiedKey === "wscat" ? <Check className="h-3 w-3 text-[#89d185]" /> : <Copy className="h-3 w-3" />}
                        {copiedKey === "wscat" ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <div className="p-2 rounded-[2px] bg-[#141414] border border-[#252526] text-[#9cdcfe] text-[11px] select-all">
                      {wscatCmd}
                    </div>
                  </div>

                  <div className="p-3 rounded-[2px] bg-[#1e1e1e] border border-[#2d2d2d] space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-[#858585]">
                      <span className="flex items-center gap-1 font-semibold text-[#cccccc]">
                        <Activity className="h-3 w-3 text-[#89d185]" />
                        Health Probe
                      </span>
                      <button
                        onClick={() => copyText("curl", curlCmd)}
                        className="flex items-center gap-1 text-[9px] text-[#858585] hover:text-white"
                      >
                        {copiedKey === "curl" ? <Check className="h-3 w-3 text-[#89d185]" /> : <Copy className="h-3 w-3" />}
                        {copiedKey === "curl" ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <div className="p-2 rounded-[2px] bg-[#141414] border border-[#252526] text-[#89d185] text-[11px] select-all">
                      {curlCmd}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="h-9 px-3.5 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between text-[11px] text-[#858585] shrink-0">
              <span>TARGET: <strong className="text-[#cccccc]">{systemStatus?.target_ws_url || ":1032"}</strong></span>
              <span className="text-[#9cdcfe]">READY</span>
            </div>
          </div>
        }
      />
    </div>
  );
}
