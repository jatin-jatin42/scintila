"use client";

import React, { useState } from "react";
import { Cpu, Terminal, Copy, Check, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DiagnosticsSummary as DiagnosticsSummaryType } from "@/domain/intelligence";
import { ChaosRule } from "@/domain/rules";
import { useStreamContext } from "@/providers/stream-provider";

interface DiagnosticsSummaryProps {
  summary: DiagnosticsSummaryType | null;
  onApplyPresetRule?: (rule: Omit<ChaosRule, "id">) => Promise<void>;
}

export function DiagnosticsSummary({ summary, onApplyPresetRule }: DiagnosticsSummaryProps) {
  const { systemStatus } = useStreamContext();
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);

  const ingressPort = systemStatus?.proxy_port || 8080;
  const wscatCmd = `npx wscat -c ws://localhost:${ingressPort}`;

  const copyWscat = () => {
    navigator.clipboard.writeText(wscatCmd);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1500);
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

  const presets = [
    {
      name: "Ack Drift (300ms)",
      action: "delay" as const,
      direction: "server_to_client" as const,
      duration_ms: 300,
      desc: "Simulate p95 network congestion on server responses to test client ack timeout.",
    },
    {
      name: "Heartbeat Drop",
      action: "heartbeat_drop" as const,
      direction: "both" as const,
      duration_ms: 0,
      desc: "Suppress RFC 6455 Ping/Pong frames to verify client automatic reconnect.",
    },
    {
      name: "TCP Zombie Drop",
      action: "zombie" as const,
      direction: "client_to_server" as const,
      duration_ms: 0,
      desc: "Simulate silent half-open TCP connection loss without close frames.",
    },
  ];

  return (
    <div className="rounded-[2px] border border-[#2d2d2d] bg-[#1e1e1e] p-3 space-y-3 font-mono text-xs">
      <div className="flex items-center justify-between border-b border-[#2d2d2d] pb-2">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#89d185]" />
          <h3 className="text-xs font-semibold text-[#e0e0e0] font-mono tracking-tight uppercase">
            Stream Diagnostics Cockpit
          </h3>
        </div>
        <Badge variant={summary?.active_anomalies ? "warning" : "success"}>
          {summary?.active_anomalies ? `${summary.active_anomalies} ANOMALIES` : "NOMINAL"}
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
        <div className="p-2 rounded-[2px] bg-[#181818] border border-[#2d2d2d]">
          <span className="text-[10px] text-[#858585] uppercase block">Active Anomalies</span>
          <span className="text-sm font-bold text-white mt-0.5 block tabular-nums">
            {summary?.active_anomalies ?? 0}
          </span>
        </div>
        <div className="p-2 rounded-[2px] bg-[#181818] border border-[#2d2d2d]">
          <span className="text-[10px] text-[#858585] uppercase block">Recent Frames</span>
          <span className="text-sm font-bold text-[#9cdcfe] mt-0.5 block tabular-nums">
            {summary?.recent_frame_count ?? 0}
          </span>
        </div>
      </div>

      <div className="p-2 rounded-[2px] bg-[#181818] border border-[#2d2d2d] font-mono text-xs space-y-1">
        <div className="flex items-center justify-between text-[10px] text-[#858585] uppercase">
          <span className="flex items-center gap-1 font-semibold text-[#cccccc]">
            <Terminal className="h-3 w-3 text-[#9cdcfe]" />
            Quick Ingress Test
          </span>
          <button
            onClick={copyWscat}
            className="flex items-center gap-1 text-[9px] text-[#858585] hover:text-white transition font-mono"
          >
            {copiedCmd ? <Check className="h-3 w-3 text-[#89d185]" /> : <Copy className="h-3 w-3 text-[#858585]" />}
            {copiedCmd ? "COPIED" : "COPY"}
          </button>
        </div>
        <div className="text-[#9cdcfe] text-[11px] select-all bg-[#1e1e1e] px-2 py-1 rounded-[2px] border border-[#2d2d2d] flex items-center justify-between font-mono">
          <span>{wscatCmd}</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[10px] text-[#858585] uppercase tracking-wide">
          Preset Chaos Experiments
        </div>

        <div className="space-y-1.5">
          {presets.map((preset) => (
            <div
              key={preset.name}
              className="p-2 rounded-[2px] border border-[#2d2d2d] bg-[#181818] text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#cccccc] text-[11px] font-mono">
                  {preset.name}
                </span>
                <button
                  onClick={() =>
                    handleApplyPreset(preset.name, {
                      action: preset.action,
                      direction: preset.direction,
                      duration_ms: preset.duration_ms,
                      enabled: true,
                    })
                  }
                  disabled={applying === preset.name}
                  className="px-2 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#cca700] text-[9px] font-mono transition flex items-center gap-1 disabled:opacity-50 font-semibold"
                >
                  <Zap className="h-3 w-3" />
                  {applying === preset.name ? "DEPLOYING..." : "INJECT"}
                </button>
              </div>
              <p className="text-[9px] text-[#858585] leading-tight font-sans">{preset.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
