"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  Radio,
  ShieldAlert,
  History,
  Cpu,
  Terminal,
  Copy,
  Check,
  Zap,
  ArrowRight,
} from "lucide-react";
import { useStreamContext } from "@/providers/stream-provider";
import { Badge } from "@/components/ui/badge";

export default function OverviewPage() {
  const { health, systemStatus, stats, rules, summary, frames, addRule } = useStreamContext();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [deploying, setDeploying] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"traffic" | "chaos" | "topology">("traffic");

  const ingressUrl = `ws://localhost:${systemStatus?.proxy_port || 8080}`;
  const upstreamUrl = systemStatus?.target_ws_url || health?.proxy_target || "ws://localhost:1032/intgr8/subscriptions";

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleQuickDeploy = async (name: string, rule: any) => {
    try {
      setDeploying(name);
      await addRule(rule);
    } finally {
      setDeploying(null);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const activeRulesCount = rules.filter((r) => r.enabled).length;

  const throughputSparkline = useMemo(() => {
    const now = Date.now();
    const buckets = new Array(20).fill(0);
    const windowMs = 20 * 1000;

    for (const f of frames) {
      const age = now - new Date(f.timestamp).getTime();
      if (age >= 0 && age <= windowMs) {
        const idx = Math.max(0, Math.min(19, 19 - Math.floor(age / 1000)));
        buckets[idx]++;
      }
    }

    const max = Math.max(1, ...buckets);
    const w = 200;
    const h = 20;
    const step = w / 19;
    return buckets
      .map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * (h - 2)).toFixed(1)}`)
      .join(" ");
  }, [frames]);

  return (
    <div className="p-5 max-w-7xl mx-auto space-y-4 font-mono text-xs h-full flex flex-col overflow-hidden">
      {/* Compact Top Ingress Bar */}
      <div className="px-4 py-2.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-xs text-white uppercase tracking-tight">
            Scintila L7 Proxy
          </span>
          <Badge variant="success">READY</Badge>
          <span className="text-[11px] text-[#858585]">→</span>
          <span className="text-[11px] text-[#9cdcfe] truncate max-w-md">{upstreamUrl}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Terminal className="h-3.5 w-3.5 text-[#9cdcfe]" />
          <code className="px-2 py-0.5 bg-[#1e1e1e] border border-[#2d2d2d] text-[#9cdcfe] text-[11px] select-all">
            {ingressUrl}
          </code>
          <button
            onClick={() => copyText("url", ingressUrl)}
            className="px-2 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#cccccc] flex items-center gap-1 text-[10px]"
          >
            {copiedKey === "url" ? <Check className="h-3 w-3 text-[#89d185]" /> : <Copy className="h-3 w-3" />}
            {copiedKey === "url" ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {/* 4 Clickable Metric Cards */}
      <div className="grid grid-cols-4 gap-3 shrink-0">
        <Link href="/inspector" className="p-3 rounded-[2px] bg-[#181818] hover:bg-[#1f1f1f] border border-[#2d2d2d] space-y-1.5 transition">
          <div className="flex items-center justify-between text-[10px] text-[#858585] uppercase">
            <span>Live Throughput</span>
            <Radio className="h-3.5 w-3.5 text-[#9cdcfe]" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-base font-bold text-white tabular-nums">{stats.totalFrames} frames</span>
            <span className="text-[10px] text-[#89d185] tabular-nums">{formatBytes(stats.bytesTransferred)}</span>
          </div>
          <div className="h-4 w-full bg-[#141414] border border-[#252526] overflow-hidden">
            <svg className="w-full h-full" viewBox="0 0 200 20" preserveAspectRatio="none">
              <polyline fill="none" stroke="#9cdcfe" strokeWidth="1.2" points={throughputSparkline} />
            </svg>
          </div>
        </Link>

        <Link href="/chaos" className="p-3 rounded-[2px] bg-[#181818] hover:bg-[#1f1f1f] border border-[#2d2d2d] space-y-1.5 transition">
          <div className="flex items-center justify-between text-[10px] text-[#858585] uppercase">
            <span>Active Chaos</span>
            <ShieldAlert className="h-3.5 w-3.5 text-[#cca700]" />
          </div>
          <div className="text-base font-bold text-[#cca700] tabular-nums">
            {activeRulesCount} <span className="text-[10px] font-normal text-[#858585]">armed</span>
          </div>
          <div className="text-[10px] text-[#858585] flex items-center justify-between">
            <span>{rules.length} configured</span>
            <span className="text-[#9cdcfe]">Open →</span>
          </div>
        </Link>

        <Link href="/diagnostics" className="p-3 rounded-[2px] bg-[#181818] hover:bg-[#1f1f1f] border border-[#2d2d2d] space-y-1.5 transition">
          <div className="flex items-center justify-between text-[10px] text-[#858585] uppercase">
            <span>Diagnostics</span>
            <Cpu className="h-3.5 w-3.5 text-[#89d185]" />
          </div>
          <div className="text-base font-bold text-[#89d185] tabular-nums">
            {summary?.active_anomalies ? `${summary.active_anomalies} Findings` : "NOMINAL"}
          </div>
          <div className="text-[10px] text-[#858585] flex items-center justify-between">
            <span>Heuristics</span>
            <span className="text-[#9cdcfe]">Inspect →</span>
          </div>
        </Link>

        <Link href="/sessions" className="p-3 rounded-[2px] bg-[#181818] hover:bg-[#1f1f1f] border border-[#2d2d2d] space-y-1.5 transition">
          <div className="flex items-center justify-between text-[10px] text-[#858585] uppercase">
            <span>Persistence</span>
            <History className="h-3.5 w-3.5 text-[#c586c0]" />
          </div>
          <div className="text-base font-bold text-[#c586c0] tabular-nums">
            {systemStatus?.db_size_pretty || "8.0 MB"}
          </div>
          <div className="text-[10px] text-[#858585] flex items-center justify-between tabular-nums">
            <span>{systemStatus?.total_sessions || 0} sess · {systemStatus?.total_frames || 0} frames</span>
            <span className="text-[#9cdcfe]">Replay →</span>
          </div>
        </Link>
      </div>

      {/* Interactive Sub-Navigation View */}
      <div className="flex-1 flex flex-col min-h-0 rounded-[2px] bg-[#181818] border border-[#2d2d2d] overflow-hidden">
        {/* Sub-Tabs */}
        <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#141414] shrink-0">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab("traffic")}
              className={`px-3 py-1 rounded-[2px] text-[11px] transition ${
                activeTab === "traffic" ? "bg-[#252526] text-white border-b border-[#0078d4]" : "text-[#858585] hover:text-[#cccccc]"
              }`}
            >
              Live Traffic ({frames.length})
            </button>
            <button
              onClick={() => setActiveTab("chaos")}
              className={`px-3 py-1 rounded-[2px] text-[11px] transition ${
                activeTab === "chaos" ? "bg-[#252526] text-[#cca700] border-b border-[#cca700]" : "text-[#858585] hover:text-[#cccccc]"
              }`}
            >
              Quick Chaos
            </button>
            <button
              onClick={() => setActiveTab("topology")}
              className={`px-3 py-1 rounded-[2px] text-[11px] transition ${
                activeTab === "topology" ? "bg-[#252526] text-[#9cdcfe] border-b border-[#9cdcfe]" : "text-[#858585] hover:text-[#cccccc]"
              }`}
            >
              Proxy Topology
            </button>
          </div>

          <Link href="/inspector" className="text-[10px] text-[#9cdcfe] hover:underline flex items-center gap-1">
            Full Inspector <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#1e1e1e]">
          {activeTab === "traffic" && (
            frames.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-[#858585] space-y-2">
                <span className="text-[#cccccc] font-semibold">NO LIVE FRAMES YET</span>
                <Link
                  href="/inspector"
                  className="px-3 py-1 rounded-[2px] bg-[#0e639c] hover:bg-[#1177bb] text-white text-[11px]"
                >
                  Open Live Inspector
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[#252526]">
                {frames.slice(0, 12).map((f) => (
                  <div key={f.id} className="py-2 flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-3 min-w-0 pr-4">
                      <span className={f.direction === "client_to_server" ? "text-[#9cdcfe] shrink-0" : "text-[#b5cea8] shrink-0"}>
                        {f.direction === "client_to_server" ? "▲ C2S" : "▼ S2C"}
                      </span>
                      <span className="text-[#858585] w-10 shrink-0">
                        {f.opcode === 1 ? "TEXT" : f.opcode === 2 ? "BIN" : "CTRL"}
                      </span>
                      <span className="text-[#cccccc] truncate">{f.payload_text || "<binary>"}</span>
                    </div>
                    <span className="text-[#858585] shrink-0 tabular-nums">{f.payload_length} B</span>
                  </div>
                ))}
              </div>
            )
          )}

          {activeTab === "chaos" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] flex items-center justify-between">
                <div>
                  <span className="font-semibold text-[#cccccc] block">500ms S2C Latency</span>
                  <span className="text-[10px] text-[#858585]">direction: server_to_client</span>
                </div>
                <button
                  onClick={() =>
                    handleQuickDeploy("delay", {
                      action: "delay",
                      direction: "server_to_client",
                      duration_ms: 500,
                      enabled: true,
                    })
                  }
                  disabled={deploying === "delay"}
                  className="px-2.5 py-1 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#cca700] text-[10px] flex items-center gap-1"
                >
                  <Zap className="h-3 w-3" />
                  {deploying === "delay" ? "..." : "Inject"}
                </button>
              </div>

              <div className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] flex items-center justify-between">
                <div>
                  <span className="font-semibold text-[#cccccc] block">Heartbeat Drop (0x9/0xA)</span>
                  <span className="text-[10px] text-[#858585]">direction: both</span>
                </div>
                <button
                  onClick={() =>
                    handleQuickDeploy("heartbeat", {
                      action: "heartbeat_drop",
                      direction: "both",
                      duration_ms: 0,
                      enabled: true,
                    })
                  }
                  disabled={deploying === "heartbeat"}
                  className="px-2.5 py-1 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#cca700] text-[10px] flex items-center gap-1"
                >
                  <Zap className="h-3 w-3" />
                  {deploying === "heartbeat" ? "..." : "Inject"}
                </button>
              </div>
            </div>
          )}

          {activeTab === "topology" && (
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] space-y-1">
                <span className="text-[9px] text-[#858585] uppercase">1. Client Ingress</span>
                <div className="font-semibold text-[#9cdcfe] truncate">{ingressUrl}</div>
              </div>
              <div className="p-3 rounded-[2px] bg-[#252526] border border-[#3c3c3c] space-y-1">
                <span className="text-[9px] text-[#cca700] uppercase">2. Scintila Proxy</span>
                <div className="font-semibold text-white">
                  {systemStatus?.active_connections || 0} active · Port {systemStatus?.proxy_port || 8080}
                </div>
              </div>
              <div className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] space-y-1">
                <span className="text-[9px] text-[#858585] uppercase">3. Upstream Target</span>
                <div className="font-semibold text-[#89d185] truncate">{upstreamUrl}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
