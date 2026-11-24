"use client";

import React, { useState } from "react";
import { X, Copy, Check, Code, Braces, Binary, Sparkles, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { Frame, Opcode } from "@/domain/frames";
import { Badge } from "@/components/ui/badge";

interface FrameDetailDrawerProps {
  frame: Frame | null;
  onClose: () => void;
  onCreateRuleFromFrame?: (action: string, direction: string, opcode: number) => void;
}

export function FrameDetailDrawer({
  frame,
  onClose,
  onCreateRuleFromFrame,
}: FrameDetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<"json" | "graphql" | "raw">("json");
  const [copied, setCopied] = useState(false);

  if (!frame) return null;

  const isC2S = frame.direction === "client_to_server";

  // Parse JSON if possible
  let parsedJson: any = null;
  let isJson = false;
  if (frame.payload_text) {
    try {
      parsedJson = JSON.parse(frame.payload_text);
      isJson = true;
    } catch {
      isJson = false;
    }
  }

  const isGraphQL =
    isJson &&
    parsedJson &&
    (parsedJson.type || (parsedJson.payload && (parsedJson.payload.query || parsedJson.payload.data)));

  const handleCopy = () => {
    if (frame.payload_text) {
      navigator.clipboard.writeText(frame.payload_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const getOpcodeName = (opcode: number) => {
    switch (opcode) {
      case Opcode.TEXT:
        return "TEXT (0x1)";
      case Opcode.BINARY:
        return "BINARY (0x2)";
      case Opcode.CLOSE:
        return "CLOSE (0x8)";
      case Opcode.PING:
        return "PING (0x9)";
      case Opcode.PONG:
        return "PONG (0xA)";
      case Opcode.CONTINUATION:
        return "CONT (0x0)";
      default:
        return `0x${opcode.toString(16)}`;
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[540px] bg-[#1e1e1e] border-l border-[#2d2d2d] shadow-2xl flex flex-col font-mono text-xs animate-in slide-in-from-right duration-150">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#2d2d2d] bg-[#181818]">
        <div className="flex items-center gap-2">
          <span
            className={`flex items-center gap-1 font-semibold text-xs ${
              isC2S ? "text-[#9cdcfe]" : "text-[#b5cea8]"
            }`}
          >
            {isC2S ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
            {isC2S ? "Client → Server" : "Server → Client"}
          </span>
          <Badge variant={isC2S ? "blue" : "success"}>{getOpcodeName(frame.opcode)}</Badge>
          {isGraphQL && <Badge variant="warning">GraphQL WS</Badge>}
        </div>

        <button
          onClick={onClose}
          className="p-1 rounded-[2px] text-[#858585] hover:text-white hover:bg-[#252526] transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-[#181818] border-b border-[#2d2d2d] text-[11px] tabular-nums">
        <div>
          <span className="text-[#858585] block text-[10px]">Payload Size</span>
          <span className="font-semibold text-white">{frame.payload_length} B</span>
        </div>
        <div>
          <span className="text-[#858585] block text-[10px]">RFC FIN Bit</span>
          <span className={`font-semibold ${frame.fin ? "text-[#89d185]" : "text-[#cca700]"}`}>
            {frame.fin ? "1 (Final)" : "0 (Fragment)"}
          </span>
        </div>
        <div>
          <span className="text-[#858585] block text-[10px]">Masked</span>
          <span className={`font-semibold ${frame.masked ? "text-[#9cdcfe]" : "text-[#858585]"}`}>
            {frame.masked ? "Yes (XOR)" : "No (Raw)"}
          </span>
        </div>
        <div>
          <span className="text-[#858585] block text-[10px]">Timestamp</span>
          <span className="font-semibold text-white">
            {new Date(frame.timestamp).toLocaleTimeString([], { hour12: false })}
          </span>
        </div>
      </div>

      <div className="px-4 py-1.5 bg-[#181818] border-b border-[#2d2d2d] flex items-center justify-between text-[11px] text-[#858585]">
        <span className="truncate">
          Session: <strong className="text-[#cccccc] font-mono">{frame.session_id}</strong>
        </span>
        <span className="tabular-nums">
          ID: <strong className="text-[#cccccc]">{frame.id.slice(0, 8)}...</strong>
        </span>
      </div>

      <div className="flex items-center justify-between px-4 pt-2 border-b border-[#2d2d2d] bg-[#1e1e1e]">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab("json")}
            className={`flex items-center gap-1.5 pb-2 px-1 border-b-2 font-medium transition text-[11px] ${
              activeTab === "json"
                ? "border-[#0078d4] text-white"
                : "border-transparent text-[#858585] hover:text-[#cccccc]"
            }`}
          >
            <Braces className="h-3 w-3" />
            Formatted JSON
          </button>

          {isGraphQL && (
            <button
              onClick={() => setActiveTab("graphql")}
              className={`flex items-center gap-1.5 pb-2 px-1 border-b-2 font-medium transition text-[11px] ${
                activeTab === "graphql"
                  ? "border-[#cca700] text-[#cca700]"
                  : "border-transparent text-[#858585] hover:text-[#cccccc]"
              }`}
            >
              <Code className="h-3 w-3" />
              GraphQL L7
            </button>
          )}

          <button
            onClick={() => setActiveTab("raw")}
            className={`flex items-center gap-1.5 pb-2 px-1 border-b-2 font-medium transition text-[11px] ${
              activeTab === "raw"
                ? "border-[#0078d4] text-white"
                : "border-transparent text-[#858585] hover:text-[#cccccc]"
            }`}
          >
            <Binary className="h-3 w-3" />
            Raw Payload
          </button>
        </div>

        <button
          onClick={handleCopy}
          className="flex items-center gap-1 text-[10px] text-[#858585] hover:text-white transition pb-1.5"
        >
          {copied ? <Check className="h-3 w-3 text-[#89d185]" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#1e1e1e]">
        {activeTab === "json" && (
          <div className="space-y-3">
            {isJson ? (
              <pre className="p-3.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#9cdcfe] font-mono text-[11px] overflow-x-auto leading-relaxed">
                {JSON.stringify(parsedJson, null, 2)}
              </pre>
            ) : (
              <div className="p-3.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#858585] font-mono text-xs">
                Payload is not JSON:
                <div className="mt-2 text-white">{frame.payload_text || "<empty>"}</div>
              </div>
            )}
          </div>
        )}

        {activeTab === "graphql" && isGraphQL && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-[2px] bg-[#221c10] border border-[#382b13]">
              <span className="text-[10px] text-[#cca700] font-semibold uppercase tracking-wider block">
                GraphQL WS Message Type
              </span>
              <p className="text-sm font-bold text-white mt-0.5">{parsedJson.type || "Query / Response"}</p>
            </div>

            {parsedJson.payload?.query && (
              <div>
                <span className="text-[#858585] font-medium block mb-1 text-[11px]">GraphQL Document</span>
                <pre className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#89d185] text-[11px] overflow-x-auto leading-relaxed">
                  {parsedJson.payload.query}
                </pre>
              </div>
            )}
          </div>
        )}

        {activeTab === "raw" && (
          <div>
            <pre className="p-3.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#cccccc] font-mono text-[11px] overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
              {frame.payload_text || "<empty>"}
            </pre>
          </div>
        )}
      </div>

      {onCreateRuleFromFrame && (
        <div className="p-3 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[#858585] text-[11px]">
            <Sparkles className="h-3.5 w-3.5 text-[#cca700]" />
            <span>Target frame</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onCreateRuleFromFrame("delay", frame.direction, frame.opcode)}
              className="px-2 py-1 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#cccccc] transition text-[10px] font-mono"
            >
              Inject 500ms Delay
            </button>
            <button
              onClick={() => onCreateRuleFromFrame("drop", frame.direction, frame.opcode)}
              className="px-2 py-1 rounded-[2px] bg-[#2f1b1c] hover:bg-[#3f2224] border border-[#4d282b] text-[#f48771] transition text-[10px] font-mono"
            >
              Drop Matching
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
