"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ChaosAction, ChaosRule, RuleDirection } from "@/domain/rules";
import { Badge } from "@/components/ui/badge";
import { ResizableSplitPane } from "@/components/ui/resizable-split-pane";

interface ChaosWorkbenchProps {
  rules: ChaosRule[];
  onAddRule: (rule: Omit<ChaosRule, "id"> & { id?: string }) => Promise<any>;
  onToggleRule?: (id: string, enabled: boolean) => Promise<void>;
  onDeleteRule?: (id: string) => Promise<void>;
}

export function ChaosWorkbench({
  rules,
  onAddRule,
  onToggleRule,
  onDeleteRule,
}: ChaosWorkbenchProps) {
  const [action, setAction] = useState<ChaosAction>("delay");
  const [direction, setDirection] = useState<RuleDirection>("both");
  const [durationMs, setDurationMs] = useState<number>(500);
  const [targetOpcode, setTargetOpcode] = useState<string>("all");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      const generatedId = `rule-${action}-${Date.now().toString(36)}`;
      await onAddRule({
        id: generatedId,
        action,
        direction,
        duration_ms: action === "delay" || action === "zombie" ? durationMs : 0,
        target_opcode: targetOpcode === "all" ? undefined : parseInt(targetOpcode, 10),
        enabled: true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const actionDescriptions: Record<ChaosAction, { title: string; desc: string }> = {
    delay: {
      title: "LATENCY INJECTION",
      desc: "Buffers frames for specified duration to test timeout handling and backpressure.",
    },
    drop: {
      title: "FRAME DROP",
      desc: "Silently drops matching frames without closing the TCP connection.",
    },
    corrupt: {
      title: "PAYLOAD MUTATION",
      desc: "Mutates raw frame bytes to verify client deserialization resilience.",
    },
    zombie: {
      title: "SILENT CONNECTION BLACKHOLE",
      desc: "Stops forwarding traffic silently without closing sockets to test client keepalive timeouts.",
    },
    heartbeat_drop: {
      title: "HEARTBEAT SUPPRESSION",
      desc: "Suppresses RFC Ping/Pong control frames to trigger client keepalive timeouts.",
    },
    fragment: {
      title: "FRAME FRAGMENTATION",
      desc: "Splits frames into RFC 6455 continuation frame fragments.",
    },
  };

  const getOpcodeLabel = (opcode?: number | null) => {
    if (opcode === null || opcode === undefined) return "ALL OPCODES";
    switch (opcode) {
      case 1:
        return "TEXT (0x1)";
      case 2:
        return "BIN (0x2)";
      case 8:
        return "CLOSE (0x8)";
      case 9:
        return "PING (0x9)";
      case 10:
        return "PONG (0xA)";
      default:
        return `0x${opcode.toString(16)}`;
    }
  };

  return (
    <div className="h-full w-full overflow-hidden bg-[#1e1e1e] font-mono text-xs">
      <ResizableSplitPane
        id="chaos"
        defaultSplit={50}
        minLeftPercent={25}
        maxLeftPercent={75}
        left={
          <div className="flex flex-col min-w-0 h-full">
            {/* Header */}
            <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#e0e0e0] uppercase tracking-tight text-[11px]">
                  Active Chaos Injection Rules
                </span>
                <Badge variant={rules.some((r) => r.enabled) ? "warning" : "muted"}>
                  {rules.filter((r) => r.enabled).length} ACTIVE / {rules.length} TOTAL
                </Badge>
              </div>
              <span className="text-[10px] text-[#858585] uppercase">L7 INTERCEPTION ENGINE</span>
            </div>

            {/* Unified Scrollable Table (Sticky Header + Lockstep Grid) */}
            <div className="flex-1 overflow-auto bg-[#1e1e1e]">
              <div className="min-w-[660px]">
                {/* Sticky Table Column Headers */}
                <div className="sticky top-0 z-10 h-7 px-3.5 border-b border-[#2d2d2d] bg-[#181818] grid grid-cols-[minmax(130px,1.4fr)_84px_120px_100px_68px_88px_40px] items-center gap-2 text-[10px] text-[#858585] uppercase tracking-wider select-none">
                  <div>RULE ID</div>
                  <div>ACTION</div>
                  <div>DIRECTION</div>
                  <div>OPCODE</div>
                  <div>PARAM</div>
                  <div>STATUS</div>
                  <div className="text-right">DEL</div>
                </div>

                {rules.length === 0 ? (
                  <div className="py-16 flex flex-col items-center justify-center text-[#858585] space-y-1.5 p-6">
                    <span className="text-[#cccccc] font-semibold tracking-wider uppercase text-[11px]">
                      NO CHAOS RULES DEPLOYED
                    </span>
                    <p className="text-[10px] text-[#858585] max-w-sm text-center">
                      Configure a rule on the right to simulate latency, drops, or corruption.
                    </p>
                  </div>
                ) : (
                  rules.map((rule) => (
                    <div
                      key={rule.id}
                      className={`h-9 px-3.5 grid grid-cols-[minmax(130px,1.4fr)_84px_120px_100px_68px_88px_40px] items-center gap-2 border-b border-[#252526] transition-colors ${
                        rule.enabled ? "bg-[#1e1e1e] text-[#cccccc]" : "bg-[#181818] text-[#858585] opacity-60"
                      }`}
                    >
                      <div className="truncate font-semibold text-[11px] text-[#e0e0e0]">
                        {rule.id}
                      </div>
                      <div>
                        <Badge variant={rule.action === "drop" ? "danger" : rule.action === "delay" ? "warning" : "blue"}>
                          {rule.action.toUpperCase()}
                        </Badge>
                      </div>
                      <div className="text-[10px] text-[#858585] truncate">
                        {rule.direction.toUpperCase()}
                      </div>
                      <div className="text-[10px] text-[#858585] truncate">
                        {getOpcodeLabel(rule.target_opcode)}
                      </div>
                      <div className="text-[10px] tabular-nums text-[#cccccc]">
                        {rule.duration_ms > 0 ? `${rule.duration_ms}ms` : "-"}
                      </div>
                      <div>
                        {onToggleRule && (
                          <button
                            onClick={() => onToggleRule(rule.id, !rule.enabled)}
                            className={`px-2 py-0.5 rounded-[2px] text-[9px] font-semibold transition ${
                              rule.enabled
                                ? "bg-[#1e2a22] text-[#89d185] border border-[#294230] hover:bg-[#28382d]"
                                : "bg-[#252526] text-[#858585] border border-[#3c3c3c] hover:bg-[#333333]"
                            }`}
                          >
                            {rule.enabled ? "ENABLED" : "DISABLED"}
                          </button>
                        )}
                      </div>
                      <div className="text-right">
                        {onDeleteRule && (
                          <button
                            onClick={() => onDeleteRule(rule.id)}
                            className="p-1 rounded-[2px] text-[#858585] hover:text-[#f48771] hover:bg-[#2f1b1c] transition inline-flex"
                            title="Delete rule"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Table Footer */}
            <div className="h-9 px-3.5 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between text-[11px] font-mono text-[#858585] shrink-0">
              <span>RULES ACTIVE: <strong className="text-[#cca700] tabular-nums">{rules.filter((r) => r.enabled).length}</strong></span>
              <span className="text-[#89d185]">INSPECTION PIPELINE ARMED</span>
            </div>
          </div>
        }
        right={
          <div className="flex flex-col min-w-0 h-full bg-[#181818] overflow-y-auto">
            <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
              <span className="font-semibold text-[#e0e0e0] uppercase tracking-tight text-[11px]">
                Rule Configuration Console
              </span>
              <span className="text-[10px] text-[#858585]">RFC 6455 CHAOS</span>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-4 flex-1">
          {/* Failure Mode Dropdown */}
          <div className="space-y-1.5">
            <label className="block text-[10px] text-[#858585] uppercase tracking-wider">
              Failure Mode
            </label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as ChaosAction)}
              className="w-full px-2.5 py-1.5 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] focus:outline-none focus:border-[#007fd4] text-[11px] font-mono"
            >
              {(Object.keys(actionDescriptions) as ChaosAction[]).map((key) => (
                <option key={key} value={key}>
                  {actionDescriptions[key].title}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-[#858585] font-sans">
              {actionDescriptions[action].desc}
            </p>
          </div>

          {/* Latency / Duration Slider */}
          {(action === "delay" || action === "zombie") && (
            <div className="p-3 rounded-[2px] bg-[#1e1e1e] border border-[#2d2d2d] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <label className="text-[#cccccc] font-medium uppercase text-[10px]">
                  {action === "delay" ? "Injection Delay" : "Blackhole Hold Duration"}
                </label>
                <span className="text-[#9cdcfe] font-bold tabular-nums">{durationMs} ms</span>
              </div>
              <input
                type="range"
                min="50"
                max="5000"
                step="50"
                value={durationMs}
                onChange={(e) => setDurationMs(parseInt(e.target.value, 10))}
                className="w-full accent-[#0078d4] h-1 bg-[#252526] rounded-none cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-[#858585] tabular-nums">
                <span>50ms (micro-jitter)</span>
                <span>1000ms (p99 drift)</span>
                <span>5000ms (timeout)</span>
              </div>
            </div>
          )}

          {/* Direction & Opcode Selectors */}
          <div className="space-y-3">
            <div>
              <label className="block text-[10px] text-[#858585] uppercase tracking-wider mb-1">
                Traffic Direction
              </label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as RuleDirection)}
                className="w-full px-2.5 py-1.5 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] focus:outline-none focus:border-[#007fd4] text-[11px]"
              >
                <option value="both">Bidirectional (Client ↔ Server)</option>
                <option value="client_to_server">Client → Server (Ingress Upstream)</option>
                <option value="server_to_client">Server → Client (Egress Downstream)</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] text-[#858585] uppercase tracking-wider mb-1">
                Target RFC Opcode
              </label>
              <select
                value={targetOpcode}
                onChange={(e) => setTargetOpcode(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] focus:outline-none focus:border-[#007fd4] text-[11px]"
              >
                <option value="all">ALL OPCODES</option>
                <option value="1">TEXT Frames (0x1)</option>
                <option value="2">BINARY Frames (0x2)</option>
                <option value="9">PING Control Frames (0x9)</option>
                <option value="10">PONG Control Frames (0xA)</option>
                <option value="8">CLOSE Control Frames (0x8)</option>
              </select>
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-8 mt-2 flex items-center justify-center gap-1.5 rounded-[2px] bg-[#0078d4] hover:bg-[#026ec1] text-white font-semibold text-[11px] tracking-wider uppercase transition disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {isSubmitting ? "DEPLOYING..." : "DEPLOY CHAOS RULE"}
          </button>
        </form>
      </div>
    }
  />
</div>
  );
}
