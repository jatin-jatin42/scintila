"use client";

import React, { useState } from "react";
import { ShieldAlert, Plus, Clock, Scissors, Flame, Skull, Activity, Zap } from "lucide-react";
import { ChaosAction, ChaosRule, RuleDirection } from "@/domain/rules";

interface RuleCreatorProps {
  onAddRule: (rule: Omit<ChaosRule, "id"> & { id?: string }) => Promise<void>;
}

export function RuleCreator({ onAddRule }: RuleCreatorProps) {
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

  const actionDescriptions: Record<ChaosAction, { title: string; desc: string; icon: React.ReactNode }> = {
    delay: {
      title: "Artificial Latency",
      desc: "Buffers frames for duration to test client timeout and ack drift.",
      icon: <Clock className="h-3.5 w-3.5 text-[#cca700]" />,
    },
    drop: {
      title: "Frame Drop",
      desc: "Silently drops matching frames without closing TCP socket.",
      icon: <Scissors className="h-3.5 w-3.5 text-[#f48771]" />,
    },
    corrupt: {
      title: "Byte Mutation",
      desc: "Mutates raw frame bytes to verify deserialization resilience.",
      icon: <Flame className="h-3.5 w-3.5 text-[#ce9178]" />,
    },
    zombie: {
      title: "TCP Zombie",
      desc: "Simulates dead TCP half-open connection by suppressing responses.",
      icon: <Skull className="h-3.5 w-3.5 text-[#c586c0]" />,
    },
    heartbeat_drop: {
      title: "Heartbeat Drop",
      desc: "Suppresses Ping/Pong control frames to trigger client reconnect.",
      icon: <Activity className="h-3.5 w-3.5 text-[#9cdcfe]" />,
    },
    fragment: {
      title: "Fragmentation",
      desc: "Splits frames into RFC 6455 continuation frame fragments.",
      icon: <Zap className="h-3.5 w-3.5 text-[#89d185]" />,
    },
  };

  return (
    <div className="rounded-[2px] border border-[#2d2d2d] bg-[#1e1e1e] p-3 space-y-3">
      <div className="flex items-center justify-between border-b border-[#2d2d2d] pb-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[#cca700]" />
          <h3 className="text-xs font-semibold text-[#e0e0e0] font-mono tracking-tight uppercase">
            Chaos Injection Studio
          </h3>
        </div>
        <span className="text-[10px] text-[#858585] font-mono">L7 Failure Engine</span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 text-xs font-mono">
        <div>
          <label className="block text-[10px] text-[#858585] uppercase tracking-wide mb-1.5">
            Failure Mode
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {(Object.keys(actionDescriptions) as ChaosAction[]).map((key) => {
              const item = actionDescriptions[key];
              const isSelected = action === key;
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => setAction(key)}
                  className={`p-2 rounded-[2px] border text-left transition flex flex-col justify-between gap-1 ${
                    isSelected
                      ? "border-[#0078d4] bg-[#264f78]/30 text-white"
                      : "border-[#2d2d2d] bg-[#252526] text-[#858585] hover:border-[#3c3c3c] hover:text-[#cccccc]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {item.icon}
                    <span className="font-semibold text-[10px] font-mono">{item.title}</span>
                  </div>
                  <p className="text-[9px] text-[#858585] line-clamp-2 leading-tight">
                    {item.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {(action === "delay" || action === "zombie") && (
          <div className="p-2.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label className="text-[#cccccc] uppercase text-[10px]">
                {action === "delay" ? "Injection Delay" : "Zombie Hold Duration"}
              </label>
              <span className="font-mono text-[#9cdcfe] font-semibold tabular-nums">
                {durationMs} ms
              </span>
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
            <div className="flex justify-between text-[9px] font-mono text-[#858585]">
              <span>50ms (jitter)</span>
              <span>1000ms (p99)</span>
              <span>5000ms (timeout)</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-[#858585] uppercase tracking-wide mb-1">
              Direction
            </label>
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as RuleDirection)}
              className="w-full px-2 py-1 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] focus:outline-none focus:border-[#007fd4] font-mono text-[11px]"
            >
              <option value="both">Bidirectional (Client ↔ Server)</option>
              <option value="client_to_server">Client → Server (Upstream)</option>
              <option value="server_to_client">Server → Client (Downstream)</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] text-[#858585] uppercase tracking-wide mb-1">
              Target Opcode
            </label>
            <select
              value={targetOpcode}
              onChange={(e) => setTargetOpcode(e.target.value)}
              className="w-full px-2 py-1 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] focus:outline-none focus:border-[#007fd4] font-mono text-[11px]"
            >
              <option value="all">ALL Opcodes</option>
              <option value="1">TEXT Only (0x1)</option>
              <option value="2">BIN Only (0x2)</option>
              <option value="9">PING Control Only (0x9)</option>
              <option value="10">PONG Control Only (0xA)</option>
              <option value="8">CLOSE Control Frames (0x8)</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full h-8 flex items-center justify-center gap-1.5 rounded-[2px] font-mono font-semibold text-[11px] tracking-wider uppercase text-white bg-[#0078d4] hover:bg-[#026ec1] transition disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {isSubmitting ? "Deploying..." : "Deploy Chaos Injection Rule"}
        </button>
      </form>
    </div>
  );
}
