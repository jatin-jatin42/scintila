"use client";

import React, { useState, useMemo } from "react";
import { X, Copy, Check, Clock, Scissors, Binary, Code2, FileText, Layers } from "lucide-react";
import { Frame, Opcode } from "@/domain/frames";
import { Badge } from "@/components/ui/badge";

interface FrameDetailPaneProps {
  frame: Frame | null;
  onClose: () => void;
  onCreateRuleFromFrame?: (action: string, direction: string, opcode: number) => void;
}

export function FrameDetailPane({
  frame,
  onClose,
  onCreateRuleFromFrame,
}: FrameDetailPaneProps) {
  const [activeTab, setActiveTab] = useState<"json" | "graphql" | "raw" | "hex" | "headers">("json");
  const [copied, setCopied] = useState(false);

  // Parse JSON if possible
  const { parsedJson, isJson, isGraphQL } = useMemo(() => {
    if (!frame?.payload_text) {
      return { parsedJson: null, isJson: false, isGraphQL: false };
    }
    try {
      const parsed = JSON.parse(frame.payload_text);
      const isGql = Boolean(
        parsed &&
          (parsed.type ||
            (parsed.payload && (parsed.payload.query || parsed.payload.data)))
      );
      return { parsedJson: parsed, isJson: true, isGraphQL: isGql };
    } catch {
      return { parsedJson: null, isJson: false, isGraphQL: false };
    }
  }, [frame]);

  // Wireshark-style 16-byte Hex Dump generator
  const hexDumpRows = useMemo(() => {
    if (!frame) return [];
    const text = frame.payload_text || "";
    // Convert string to bytes
    const encoder = new TextEncoder();
    const bytes = encoder.encode(text);
    const rows = [];
    const len = bytes.length;

    for (let offset = 0; offset < len; offset += 16) {
      const offsetHex = offset.toString(16).padStart(8, "0");
      const chunk = bytes.slice(offset, offset + 16);

      // Format first 8 bytes and second 8 bytes
      const hexGroup1: string[] = [];
      const hexGroup2: string[] = [];
      let ascii = "";

      for (let i = 0; i < 16; i++) {
        if (i < chunk.length) {
          const b = chunk[i];
          const hex = b.toString(16).padStart(2, "0");
          if (i < 8) hexGroup1.push(hex);
          else hexGroup2.push(hex);

          // Printable ASCII (0x20 to 0x7E)
          if (b >= 32 && b <= 126) {
            ascii += String.fromCharCode(b);
          } else {
            ascii += ".";
          }
        } else {
          if (i < 8) hexGroup1.push("  ");
          else hexGroup2.push("  ");
        }
      }

      rows.push({
        offsetHex,
        hex1: hexGroup1.join(" "),
        hex2: hexGroup2.join(" "),
        ascii,
      });
    }

    return rows;
  }, [frame]);

  if (!frame) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-[#858585] font-mono text-[11px] p-6 bg-[#181818]">
        <div className="p-2.5 rounded-[2px] border border-[#2d2d2d] bg-[#1e1e1e] text-[#cccccc] mb-2 uppercase tracking-wide">
          NO FRAME SELECTED
        </div>
        <p className="text-[#858585] text-center max-w-xs">
          Select any WebSocket frame from the stream feed on the left to inspect raw bytes, JSON trees, or GraphQL operations.
        </p>
      </div>
    );
  }

  const isC2S = frame.direction === "client_to_server";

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
      default:
        return `CONT (0x${opcode.toString(16)})`;
    }
  };

  return (
    <div className="h-full flex flex-col font-mono text-xs bg-[#1e1e1e] select-text">
      {/* Top Header Bar */}
      <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
        <div className="flex items-center gap-2">
          <span
            className={`font-semibold text-[10px] uppercase ${
              isC2S ? "text-[#9cdcfe]" : "text-[#b5cea8]"
            }`}
          >
            {isC2S ? "▲ CLIENT → SERVER" : "▼ SERVER → CLIENT"}
          </span>
          <Badge variant={isC2S ? "blue" : "success"}>{getOpcodeName(frame.opcode)}</Badge>
          {isGraphQL && <Badge variant="warning">GRAPHQL WS</Badge>}
        </div>

        <button
          onClick={onClose}
          className="p-1 rounded-[2px] text-[#858585] hover:text-white hover:bg-[#252526] transition"
          title="Deselect frame"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* RFC 6455 Protocol Strip */}
      <div className="grid grid-cols-4 border-b border-[#2d2d2d] bg-[#181818] text-[10px] tabular-nums divide-x divide-[#2d2d2d] shrink-0">
        <div className="px-3 py-1.5">
          <span className="text-[#858585] block text-[9px] uppercase">PAYLOAD</span>
          <span className="font-semibold text-[#cccccc]">{frame.payload_length} B</span>
        </div>
        <div className="px-3 py-1.5">
          <span className="text-[#858585] block text-[9px] uppercase">FIN BIT</span>
          <span className={frame.fin ? "text-[#89d185] font-semibold" : "text-[#cca700] font-semibold"}>
            {frame.fin ? "1 (Final)" : "0 (Chunk)"}
          </span>
        </div>
        <div className="px-3 py-1.5">
          <span className="text-[#858585] block text-[9px] uppercase">MASKED</span>
          <span className={frame.masked ? "text-[#9cdcfe] font-semibold" : "text-[#858585]"}>
            {frame.masked ? "XOR (Yes)" : "Raw (No)"}
          </span>
        </div>
        <div className="px-3 py-1.5">
          <span className="text-[#858585] block text-[9px] uppercase">TIME</span>
          <span className="text-[#cccccc] font-semibold">
            {new Date(frame.timestamp).toLocaleTimeString([], { hour12: false })}
          </span>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="h-8 px-2 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] text-[11px] shrink-0 overflow-x-auto whitespace-nowrap gap-2">
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setActiveTab("json")}
            className={`px-2 py-1 rounded-[2px] transition flex items-center gap-1 ${
              activeTab === "json"
                ? "bg-[#252526] text-white font-medium border-b border-[#0078d4]"
                : "text-[#858585] hover:text-[#cccccc]"
            }`}
          >
            <Code2 className="h-3 w-3" />
            JSON Tree
          </button>
          {isGraphQL && (
            <button
              onClick={() => setActiveTab("graphql")}
              className={`px-2 py-1 rounded-[2px] transition flex items-center gap-1 ${
                activeTab === "graphql"
                  ? "bg-[#252526] text-[#cca700] font-medium border-b border-[#cca700]"
                  : "text-[#858585] hover:text-[#cccccc]"
              }`}
            >
              <Layers className="h-3 w-3" />
              GraphQL L7
            </button>
          )}
          <button
            onClick={() => setActiveTab("hex")}
            className={`px-2 py-1 rounded-[2px] transition flex items-center gap-1 ${
              activeTab === "hex"
                ? "bg-[#252526] text-[#9cdcfe] font-medium border-b border-[#9cdcfe]"
                : "text-[#858585] hover:text-[#cccccc]"
            }`}
          >
            <Binary className="h-3 w-3" />
            Hex Dump
          </button>
          <button
            onClick={() => setActiveTab("raw")}
            className={`px-2 py-1 rounded-[2px] transition flex items-center gap-1 ${
              activeTab === "raw"
                ? "bg-[#252526] text-white font-medium border-b border-[#0078d4]"
                : "text-[#858585] hover:text-[#cccccc]"
            }`}
          >
            <FileText className="h-3 w-3" />
            Raw
          </button>
          <button
            onClick={() => setActiveTab("headers")}
            className={`px-2 py-1 rounded-[2px] transition ${
              activeTab === "headers"
                ? "bg-[#252526] text-white font-medium border-b border-[#0078d4]"
                : "text-[#858585] hover:text-[#cccccc]"
            }`}
          >
            Headers
          </button>
        </div>

        <button
          onClick={handleCopy}
          className="flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[#252526] border border-[#3c3c3c] text-[#858585] hover:text-white transition text-[10px]"
        >
          {copied ? <Check className="h-3 w-3 text-[#89d185]" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      {/* Body Payload Display */}
      <div className="flex-1 overflow-auto p-3 bg-[#1e1e1e]">
        {/* Tab 1: JSON Tree */}
        {activeTab === "json" && (
          <div className="h-full">
            {isJson ? (
              <pre className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#9cdcfe] font-mono text-[11px] leading-relaxed overflow-auto">
                {JSON.stringify(parsedJson, null, 2)}
              </pre>
            ) : (
              <div className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#858585] text-[11px]">
                <span className="text-[#858585] block mb-1 uppercase text-[10px]">Non-JSON Content:</span>
                <div className="text-[#cccccc] whitespace-pre-wrap break-all">
                  {frame.payload_text || "<empty>"}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: GraphQL L7 */}
        {activeTab === "graphql" && isGraphQL && (
          <div className="space-y-2.5">
            <div className="p-2.5 rounded-[2px] bg-[#221c10] border border-[#382b13]">
              <span className="text-[9px] text-[#cca700] uppercase tracking-wider block">
                Operation Type
              </span>
              <p className="text-xs font-semibold text-white mt-0.5">
                {parsedJson.type || "Subscription Message"}
              </p>
              {parsedJson.id && (
                <p className="text-[10px] text-[#858585] mt-0.5">
                  ID: <span className="text-[#cca700] font-mono">{parsedJson.id}</span>
                </p>
              )}
            </div>

            {parsedJson.payload?.query && (
              <div>
                <span className="text-[#858585] text-[10px] uppercase block mb-1">
                  Query Document
                </span>
                <pre className="p-2.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#89d185] text-[11px] overflow-auto leading-relaxed">
                  {parsedJson.payload.query}
                </pre>
              </div>
            )}

            {parsedJson.payload?.variables && (
              <div>
                <span className="text-[#858585] text-[10px] uppercase block mb-1">Variables</span>
                <pre className="p-2.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#ce9178] text-[11px] overflow-auto">
                  {JSON.stringify(parsedJson.payload.variables, null, 2)}
                </pre>
              </div>
            )}

            {parsedJson.payload?.data && (
              <div>
                <span className="text-[#858585] text-[10px] uppercase block mb-1">Data Response</span>
                <pre className="p-2.5 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#9cdcfe] text-[11px] overflow-auto leading-relaxed">
                  {JSON.stringify(parsedJson.payload.data, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Wireshark-Style Hex Dump */}
        {activeTab === "hex" && (
          <div className="h-full">
            <div className="p-3 rounded-[2px] bg-[#141414] border border-[#2d2d2d] overflow-x-auto">
              <div className="min-w-max font-mono">
                <div className="grid grid-cols-[72px_185px_185px_140px] items-center gap-2 text-[10px] text-[#6e7681] border-b border-[#2d2d2d] pb-1 mb-1.5 select-none whitespace-nowrap">
                  <span>OFFSET</span>
                  <span>00 01 02 03 04 05 06 07</span>
                  <span>08 09 0A 0B 0C 0D 0E 0F</span>
                  <span className="pl-2">ASCII</span>
                </div>
                <div className="text-[11px] leading-snug">
                  {hexDumpRows.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-[72px_185px_185px_140px] items-center gap-2 hover:bg-[#1e1e1e] py-0.5 whitespace-nowrap"
                    >
                      <span className="text-[#6e7681] tabular-nums select-none">{row.offsetHex}</span>
                      <span className="text-[#9cdcfe] tabular-nums">{row.hex1}</span>
                      <span className="text-[#9cdcfe] tabular-nums">{row.hex2}</span>
                      <span className="text-[#ce9178] border-l border-[#2d2d2d] pl-2 whitespace-pre">
                        {row.ascii}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Raw Payload */}
        {activeTab === "raw" && (
          <div>
            <pre className="p-3 rounded-[2px] bg-[#181818] border border-[#2d2d2d] text-[#cccccc] font-mono text-[11px] leading-relaxed overflow-auto whitespace-pre-wrap break-all">
              {frame.payload_text || "<binary payload>"}
            </pre>
          </div>
        )}

        {/* Tab 5: RFC Headers */}
        {activeTab === "headers" && (
          <div className="space-y-2">
            <table className="w-full text-left border-collapse text-[11px]">
              <tbody className="divide-y divide-[#2d2d2d]">
                <tr>
                  <td className="py-1.5 text-[#858585] w-32 uppercase text-[10px]">Session ID</td>
                  <td className="py-1.5 text-[#cccccc] font-mono">{frame.session_id}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[#858585] uppercase text-[10px]">Frame ID</td>
                  <td className="py-1.5 text-[#cccccc] font-mono">{frame.id}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[#858585] uppercase text-[10px]">Direction</td>
                  <td className="py-1.5 text-[#cccccc]">
                    {frame.direction === "client_to_server" ? "Ingress (▲ C2S)" : "Egress (▼ S2C)"}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[#858585] uppercase text-[10px]">RFC Opcode</td>
                  <td className="py-1.5 text-[#cccccc]">{getOpcodeName(frame.opcode)}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[#858585] uppercase text-[10px]">Mask Bit</td>
                  <td className="py-1.5 text-[#cccccc]">{frame.masked ? "1 (Client XOR Key Applied)" : "0 (Unmasked)"}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[#858585] uppercase text-[10px]">FIN Bit</td>
                  <td className="py-1.5 text-[#cccccc]">{frame.fin ? "1 (Final Frame)" : "0 (Continuation Follows)"}</td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[#858585] uppercase text-[10px]">Frame Length</td>
                  <td className="py-1.5 text-[#cccccc] tabular-nums">{frame.payload_length} bytes</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Action Footer */}
      {onCreateRuleFromFrame && (
        <div className="h-9 px-3.5 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between shrink-0">
          <span className="text-[#858585] text-[10px] uppercase">Chaos Action:</span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onCreateRuleFromFrame("delay", frame.direction, frame.opcode)}
              className="px-2.5 py-1 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#cccccc] text-[10px] flex items-center gap-1.5"
            >
              <Clock className="h-3 w-3 text-[#cca700]" />
              +500ms Delay
            </button>
            <button
              onClick={() => onCreateRuleFromFrame("drop", frame.direction, frame.opcode)}
              className="px-2.5 py-1 rounded-[2px] bg-[#2f1b1c] hover:bg-[#3f2224] border border-[#4d282b] text-[#f48771] text-[10px] flex items-center gap-1.5"
            >
              <Scissors className="h-3 w-3 text-[#f48771]" />
              Drop Opcode
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
