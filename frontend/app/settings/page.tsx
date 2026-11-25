"use client";

import React, { useState, useEffect } from "react";
import {
  RotateCcw,
  Save,
  Check,
  RefreshCw,
  Table,
} from "lucide-react";
import { useStreamContext } from "@/providers/stream-provider";
import { Badge } from "@/components/ui/badge";
import { ResizableSplitPane } from "@/components/ui/resizable-split-pane";
import { apiClient } from "@/lib/api/client";

export default function SettingsPage() {
  const { settings, systemStatus, updateSettings, resetSettings, refreshAll, loading } =
    useStreamContext();

  const [leftTab, setLeftTab] = useState<"routing" | "security">("routing");
  const [rightTab, setRightTab] = useState<"spooler" | "schema">("spooler");

  const [formData, setFormData] = useState({
    target_ws_url: "ws://localhost:1032/intgr8/subscriptions",
    proxy_port: 8080,
    max_frame_size: 16777216,
    max_handshake_size: 65536,
    redact_sensitive_data: true,
    record_all_sessions: true,
    spooler_batch_size: 100,
    spooler_flush_interval_ms: 250,
    spooler_max_queue_size: 5000,
    max_delay_queue_size: 500,
  });

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [recentTargets, setRecentTargets] = useState<{ id: string; value: string }[]>([]);

  useEffect(() => {
    apiClient<{ id: string; value: string }[]>("/api/v1/history?input_type=target_ws_url&limit=7")
      .then((rows) => setRecentTargets(rows))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (settings?.flat) {
      setFormData({
        target_ws_url: settings.flat.target_ws_url ?? "ws://localhost:1032/intgr8/subscriptions",
        proxy_port: settings.flat.proxy_port ?? 8080,
        max_frame_size: settings.flat.max_frame_size ?? 16777216,
        max_handshake_size: settings.flat.max_handshake_size ?? 65536,
        redact_sensitive_data: settings.flat.redact_sensitive_data ?? true,
        record_all_sessions: settings.flat.record_all_sessions ?? true,
        spooler_batch_size: settings.flat.spooler_batch_size ?? 100,
        spooler_flush_interval_ms: settings.flat.spooler_flush_interval_ms ?? 250,
        spooler_max_queue_size: settings.flat.spooler_max_queue_size ?? 5000,
        max_delay_queue_size: settings.flat.max_delay_queue_size ?? 500,
      });
      setHasChanges(false);
    }
  }, [settings]);

  const handleChange = (key: string, value: any) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
    setSaveSuccess(false);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    try {
      setSaving(true);
      await updateSettings(formData);
      if (formData.target_ws_url.trim()) {
        apiClient("/api/v1/history", {
          method: "POST",
          body: JSON.stringify({ input_type: "target_ws_url", value: formData.target_ws_url.trim() }),
        })
          .then(() =>
            apiClient<{ id: string; value: string }[]>("/api/v1/history?input_type=target_ws_url&limit=7")
          )
          .then((rows) => setRecentTargets(rows))
          .catch(() => {});
      }
      setSaveSuccess(true);
      setHasChanges(false);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error("Failed to save settings:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!confirm("Reset all settings to defaults in PostgreSQL?")) return;
    try {
      setResetting(true);
      await resetSettings();
      setHasChanges(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="h-full w-full overflow-hidden bg-[#1e1e1e] font-mono text-xs">
      <ResizableSplitPane
        id="settings"
        defaultSplit={50}
        minLeftPercent={30}
        maxLeftPercent={70}
        left={
          <div className="flex flex-col min-w-0 h-full">
            {/* Header Bar */}
            <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#e0e0e0] uppercase tracking-tight text-[11px]">
                  Proxy Configuration
                </span>
                <Badge variant="blue">DB</Badge>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={refreshAll}
                  disabled={loading}
                  className="px-2 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#2d2d2d] text-[#cccccc] flex items-center gap-1 transition text-[10px]"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
                  Sync
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={resetting}
                  className="px-2 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#2d2d2d] text-[#f48771] flex items-center gap-1 transition text-[10px]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => handleSave()}
                  disabled={saving || !hasChanges}
                  className={`px-2.5 py-0.5 rounded-[2px] border text-[10px] font-semibold flex items-center gap-1 transition ${
                    hasChanges
                      ? "bg-[#0e639c] hover:bg-[#1177bb] border-[#1177bb] text-white"
                      : "bg-[#252526] border-[#3c3c3c] text-[#858585] cursor-not-allowed"
                  }`}
                >
                  {saveSuccess ? <Check className="h-3 w-3 text-[#89d185]" /> : <Save className="h-3 w-3" />}
                  {saving ? "Saving..." : saveSuccess ? "Saved" : "Save"}
                </button>
              </div>
            </div>

            {/* Sub-Tabs */}
            <div className="h-8 px-3 border-b border-[#2d2d2d] bg-[#181818] flex items-center gap-1 shrink-0 text-[11px]">
              <button
                onClick={() => setLeftTab("routing")}
                className={`px-2.5 py-1 rounded-[2px] transition ${
                  leftTab === "routing" ? "bg-[#252526] text-white border-b border-[#0078d4]" : "text-[#858585] hover:text-[#cccccc]"
                }`}
              >
                Routing & Ports
              </button>
              <button
                onClick={() => setLeftTab("security")}
                className={`px-2.5 py-1 rounded-[2px] transition ${
                  leftTab === "security" ? "bg-[#252526] text-[#cca700] border-b border-[#cca700]" : "text-[#858585] hover:text-[#cccccc]"
                }`}
              >
                Security & Limits
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#1e1e1e]">
              {leftTab === "routing" && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold text-[#cccccc] uppercase flex justify-between">
                      <span>Target Upstream WebSocket URL</span>
                      <span className="text-[#89d185]">Runtime Applied</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={formData.target_ws_url}
                        onChange={(e) => handleChange("target_ws_url", e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-[2px] bg-[#181818] border border-[#3c3c3c] text-white focus:outline-none focus:border-[#0e639c] text-xs font-mono"
                      />
                      {recentTargets.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) handleChange("target_ws_url", e.target.value);
                          }}
                          title="Recent Upstream URLs (Latest 7)"
                          className="px-2 py-1.5 rounded-[2px] bg-[#252526] border border-[#3c3c3c] text-[#9cdcfe] text-[11px] font-mono focus:outline-none focus:border-[#0e639c] max-w-[130px] shrink-0"
                        >
                          <option value="">Recent ({recentTargets.length})</option>
                          {recentTargets.map((h) => (
                            <option key={h.id} value={h.value}>
                              {h.value}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-semibold text-[#cccccc] uppercase flex justify-between">
                      <span>Proxy Ingress Port</span>
                      <span className="text-[#858585]">TCP Listener</span>
                    </label>
                    <input
                      type="number"
                      value={formData.proxy_port}
                      onChange={(e) => handleChange("proxy_port", parseInt(e.target.value, 10) || 8080)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] bg-[#181818] border border-[#3c3c3c] text-white focus:outline-none focus:border-[#0e639c] text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}

              {leftTab === "security" && (
                <div className="space-y-3">
                  <div className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#cccccc]">
                      Sensitive Token & PII Masking
                    </span>
                    <button
                      type="button"
                      onClick={() => handleChange("redact_sensitive_data", !formData.redact_sensitive_data)}
                      className={`px-2.5 py-1 rounded-[2px] text-[10px] font-semibold border transition ${
                        formData.redact_sensitive_data
                          ? "bg-[#1e2e1e] border-[#2e5e2e] text-[#89d185]"
                          : "bg-[#252526] border-[#3c3c3c] text-[#858585]"
                      }`}
                    >
                      {formData.redact_sensitive_data ? "ACTIVE" : "DISABLED"}
                    </button>
                  </div>

                  <div className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#cccccc]">
                      Automatic Session Recording
                    </span>
                    <button
                      type="button"
                      onClick={() => handleChange("record_all_sessions", !formData.record_all_sessions)}
                      className={`px-2.5 py-1 rounded-[2px] text-[10px] font-semibold border transition ${
                        formData.record_all_sessions
                          ? "bg-[#1e2e1e] border-[#2e5e2e] text-[#89d185]"
                          : "bg-[#252526] border-[#3c3c3c] text-[#858585]"
                      }`}
                    >
                      {formData.record_all_sessions ? "ACTIVE" : "MANUAL"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-[#cccccc] flex justify-between uppercase">
                        <span>Max Frame Size</span>
                        <span className="text-[#9cdcfe] tabular-nums">
                          {(formData.max_frame_size / (1024 * 1024)).toFixed(0)} MB
                        </span>
                      </label>
                      <input
                        type="number"
                        value={formData.max_frame_size}
                        onChange={(e) => handleChange("max_frame_size", parseInt(e.target.value, 10) || 16777216)}
                        className="w-full px-2 py-1.5 rounded-[2px] bg-[#181818] border border-[#3c3c3c] text-white focus:outline-none focus:border-[#0e639c] text-xs font-mono tabular-nums"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-[#cccccc] flex justify-between uppercase">
                        <span>Max Handshake</span>
                        <span className="text-[#9cdcfe] tabular-nums">
                          {(formData.max_handshake_size / 1024).toFixed(0)} KB
                        </span>
                      </label>
                      <input
                        type="number"
                        value={formData.max_handshake_size}
                        onChange={(e) => handleChange("max_handshake_size", parseInt(e.target.value, 10) || 65536)}
                        className="w-full px-2 py-1.5 rounded-[2px] bg-[#181818] border border-[#3c3c3c] text-white focus:outline-none focus:border-[#0e639c] text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="h-9 px-3.5 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between text-[11px] text-[#858585] shrink-0">
              <span>PORT: <strong className="text-[#89d185]">:{formData.proxy_port}</strong></span>
              <span className="text-[#9cdcfe]">SYNCHRONIZED</span>
            </div>
          </div>
        }
        right={
          <div className="flex flex-col min-w-0 h-full bg-[#181818]">
            {/* Header Bar */}
            <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
              <span className="font-semibold text-[#e0e0e0] uppercase tracking-tight text-[11px]">
                Persistence & Storage
              </span>
              <Badge variant="success">POSTGRESQL 16</Badge>
            </div>

            {/* Sub-Tabs */}
            <div className="h-8 px-3 border-b border-[#2d2d2d] bg-[#181818] flex items-center gap-1 shrink-0 text-[11px]">
              <button
                onClick={() => setRightTab("spooler")}
                className={`px-2.5 py-1 rounded-[2px] transition ${
                  rightTab === "spooler" ? "bg-[#252526] text-[#c586c0] border-b border-[#c586c0]" : "text-[#858585] hover:text-[#cccccc]"
                }`}
              >
                Spooler Config
              </button>
              <button
                onClick={() => setRightTab("schema")}
                className={`px-2.5 py-1 rounded-[2px] transition ${
                  rightTab === "schema" ? "bg-[#252526] text-[#9cdcfe] border-b border-[#9cdcfe]" : "text-[#858585] hover:text-[#cccccc]"
                }`}
              >
                Schema Tables
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {rightTab === "spooler" && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-[#cccccc] block uppercase">
                      Spooler Batch Size (Frames)
                    </label>
                    <input
                      type="number"
                      value={formData.spooler_batch_size}
                      onChange={(e) => handleChange("spooler_batch_size", parseInt(e.target.value, 10) || 100)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] bg-[#1e1e1e] border border-[#3c3c3c] text-white focus:outline-none focus:border-[#0e639c] text-xs font-mono tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-[#cccccc] block uppercase">
                      Flush Interval (ms)
                    </label>
                    <input
                      type="number"
                      value={formData.spooler_flush_interval_ms}
                      onChange={(e) => handleChange("spooler_flush_interval_ms", parseInt(e.target.value, 10) || 250)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] bg-[#1e1e1e] border border-[#3c3c3c] text-white focus:outline-none focus:border-[#0e639c] text-xs font-mono tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-[#cccccc] block uppercase">
                      Backpressure Delay Queue Limit
                    </label>
                    <input
                      type="number"
                      value={formData.max_delay_queue_size}
                      onChange={(e) => handleChange("max_delay_queue_size", parseInt(e.target.value, 10) || 500)}
                      className="w-full px-2.5 py-1.5 rounded-[2px] bg-[#1e1e1e] border border-[#3c3c3c] text-white focus:outline-none focus:border-[#0e639c] text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>
              )}

              {rightTab === "schema" && (
                <div className="space-y-2">
                  {[
                    { name: "workspaces", desc: "18h TTL isolated sessions", color: "text-[#4ec9b0]" },
                    { name: "system_settings", desc: "Active proxy config", color: "text-[#9cdcfe]" },
                    { name: "sessions", desc: `${systemStatus?.total_sessions || 0} sessions`, color: "text-[#89d185]" },
                    { name: "session_frames", desc: `${systemStatus?.total_frames || 0} frames`, color: "text-[#c586c0]" },
                    { name: "client_presets", desc: "User socket presets", color: "text-[#ce9178]" },
                    { name: "user_input_history", desc: "Top-7 recent inputs", color: "text-[#9cdcfe]" },
                    { name: "anomalies", desc: "Heuristic findings", color: "text-[#cca700]" },
                  ].map((tbl) => (
                    <div key={tbl.name} className="p-2.5 rounded-[2px] bg-[#1e1e1e] border border-[#252526] flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-2">
                        <Table className={`h-3.5 w-3.5 ${tbl.color}`} />
                        <span className="font-semibold text-white">{tbl.name}</span>
                      </div>
                      <span className="text-[10px] text-[#858585] tabular-nums">{tbl.desc}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="h-9 px-3.5 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between text-[11px] text-[#858585] shrink-0">
              <span>STORAGE: <strong className="text-[#c586c0]">{systemStatus?.db_size_pretty || "8.0 MB"}</strong></span>
              <span>CONNECTED</span>
            </div>
          </div>
        }
      />
    </div>
  );
}
