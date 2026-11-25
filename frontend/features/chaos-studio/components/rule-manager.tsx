"use client";

import React from "react";
import { ShieldAlert, Trash2, Clock, Scissors, Flame, Skull, Activity, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ChaosAction, ChaosRule } from "@/domain/rules";

interface RuleManagerProps {
  rules: ChaosRule[];
  onToggleRule?: (id: string, enabled: boolean) => Promise<void>;
  onDeleteRule?: (id: string) => Promise<void>;
}

export function RuleManager({ rules, onToggleRule, onDeleteRule }: RuleManagerProps) {
  const getActionIcon = (action: ChaosAction) => {
    switch (action) {
      case "delay":
        return <Clock className="h-3.5 w-3.5 text-[#cca700]" />;
      case "drop":
        return <Scissors className="h-3.5 w-3.5 text-[#f48771]" />;
      case "corrupt":
        return <Flame className="h-3.5 w-3.5 text-[#ce9178]" />;
      case "zombie":
        return <Skull className="h-3.5 w-3.5 text-[#c586c0]" />;
      case "heartbeat_drop":
        return <Activity className="h-3.5 w-3.5 text-[#9cdcfe]" />;
      case "fragment":
        return <Zap className="h-3.5 w-3.5 text-[#89d185]" />;
    }
  };

  const getOpcodeLabel = (opcode?: number | null) => {
    if (opcode === null || opcode === undefined) return "ALL";
    switch (opcode) {
      case 1:
        return "TEXT";
      case 2:
        return "BIN";
      case 8:
        return "CLOSE";
      case 9:
        return "PING";
      case 10:
        return "PONG";
      default:
        return `0x${opcode.toString(16)}`;
    }
  };

  return (
    <div className="rounded-[2px] border border-[#2d2d2d] bg-[#1e1e1e] p-3 space-y-3">
      <div className="flex items-center justify-between border-b border-[#2d2d2d] pb-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[#cca700]" />
          <h3 className="text-xs font-semibold text-[#e0e0e0] font-mono tracking-tight uppercase">
            Active Chaos Rules
          </h3>
        </div>
        <Badge variant={rules.some((r) => r.enabled) ? "warning" : "muted"}>
          {rules.filter((r) => r.enabled).length} Enabled / {rules.length} Total
        </Badge>
      </div>

      {rules.length === 0 ? (
        <div className="py-6 text-center text-[#858585] text-xs font-mono">
          <p className="font-semibold text-[#cccccc] uppercase tracking-wide text-[11px]">
            No Chaos Rules Configured
          </p>
          <p className="text-[10px] text-[#858585] mt-1 font-sans">
            Deploy a rule to simulate real-world L7 network failures.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#252526] font-mono text-xs">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className={`py-2 px-2 flex items-center justify-between transition-colors rounded-[2px] ${
                rule.enabled ? "bg-[#252526]" : "opacity-50"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="p-1 rounded-[2px] bg-[#181818] border border-[#2d2d2d]">
                  {getActionIcon(rule.action)}
                </div>

                <div>
                  <div className="flex items-center gap-2 font-semibold text-white text-[11px]">
                    <span className="capitalize">{rule.action.replace("_", " ")}</span>
                    <span className="text-[9px] px-1 py-0.2 rounded-[2px] bg-[#2d2d2d] text-[#858585] font-normal">
                      {rule.direction.toUpperCase()}
                    </span>
                    <span className="text-[9px] px-1 py-0.2 rounded-[2px] bg-[#1b2738] text-[#9cdcfe] border border-[#263c58]">
                      {getOpcodeLabel(rule.target_opcode)}
                    </span>
                  </div>

                  <p className="text-[10px] text-[#858585] tabular-nums">
                    ID: <span className="text-[#cccccc]">{rule.id}</span>
                    {rule.duration_ms > 0 && (
                      <span className="ml-2 text-[#9cdcfe] font-semibold">
                        ({rule.duration_ms}ms)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {onToggleRule && (
                  <button
                    onClick={() => onToggleRule(rule.id, !rule.enabled)}
                    className={`px-2 py-0.5 rounded-[2px] text-[10px] font-mono font-semibold transition ${
                      rule.enabled
                        ? "bg-[#1e2a22] text-[#89d185] border border-[#294230]"
                        : "bg-[#252526] text-[#858585] hover:bg-[#333333]"
                    }`}
                  >
                    {rule.enabled ? "ACTIVE" : "PAUSED"}
                  </button>
                )}

                {onDeleteRule && (
                  <button
                    onClick={() => onDeleteRule(rule.id)}
                    title="Delete Rule"
                    className="p-1 rounded-[2px] text-[#858585] hover:text-[#f48771] transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
