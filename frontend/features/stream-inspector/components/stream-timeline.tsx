"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import { Play, Pause, Trash2, Search } from "lucide-react";
import { ExportDropdown } from "@/components/ui/export-dropdown";
import { Frame, Opcode } from "@/domain/frames";
import { FrameRow } from "./frame-row";
import { FrameDetailPane } from "./frame-detail-pane";
import { ClientSimulatorBar } from "./client-simulator-bar";
import { StreamMetricsBar } from "./stream-metrics-bar";
import { VirtualizedFrameTable } from "./virtualized-frame-table";
import { StreamConnectionStatus } from "@/lib/sse/use-stream-events";
import { ResizableSplitPane } from "@/components/ui/resizable-split-pane";

interface StreamTimelineProps {
  frames: Frame[];
  status: StreamConnectionStatus;
  isPaused: boolean;
  onTogglePause: () => void;
  onClearFrames: () => void;
  selectedFrame?: Frame | null;
  onSelectFrame?: (frame: Frame) => void;
  onCreateRuleFromFrame?: (action: string, direction: string, opcode: number) => void;
}

export function StreamTimeline({
  frames,
  status,
  isPaused,
  onTogglePause,
  onClearFrames,
  selectedFrame,
  onSelectFrame,
  onCreateRuleFromFrame,
}: StreamTimelineProps) {
  const [directionFilter, setDirectionFilter] = useState<string>("all");
  const [opcodeFilter, setOpcodeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // [/] shortcut to focus search input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      const isInput =
        activeElement &&
        (activeElement.tagName === "INPUT" ||
          activeElement.tagName === "TEXTAREA" ||
          activeElement.tagName === "SELECT");

      if (e.key === "/" && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const filteredFrames = useMemo(() => {
    return frames.filter((frame) => {
      if (directionFilter !== "all" && frame.direction !== directionFilter) {
        return false;
      }
      if (opcodeFilter === "text" && frame.opcode !== Opcode.TEXT) return false;
      if (opcodeFilter === "binary" && frame.opcode !== Opcode.BINARY) return false;
      if (
        opcodeFilter === "control" &&
        ![Opcode.PING, Opcode.PONG, Opcode.CLOSE].includes(frame.opcode)
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const text = (frame.payload_text || "").toLowerCase();
        const sess = frame.session_id.toLowerCase();
        if (!text.includes(query) && !sess.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [frames, directionFilter, opcodeFilter, searchQuery]);

  const handleExport = (format: "json" | "csv") => {
    if (filteredFrames.length === 0) return;
    let content = "";
    let mime = "application/json;charset=utf-8";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

    if (format === "json") {
      content = JSON.stringify(filteredFrames, null, 2);
    } else {
      mime = "text/csv;charset=utf-8";
      const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
      const header = "id,session_id,timestamp,direction,opcode,payload_length,masked,fin,payload_text";
      const rows = filteredFrames.map((f) =>
        [
          escapeCsv(f.id),
          escapeCsv(f.session_id),
          escapeCsv(f.timestamp),
          escapeCsv(f.direction),
          f.opcode,
          f.payload_length,
          f.masked,
          f.fin,
          escapeCsv(f.payload_text || ""),
        ].join(",")
      );
      content = [header, ...rows].join("\n");
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `scintila-frames-${stamp}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full w-full overflow-hidden bg-[#1e1e1e]">
      <ResizableSplitPane
        id="inspector"
        defaultSplit={50}
        minLeftPercent={25}
        maxLeftPercent={75}
        left={
          <div className="flex flex-col min-w-0 h-full">
            {/* Interactive Client Simulator Console */}
            <ClientSimulatorBar />

            {/* Real-time Telemetry & Throughput Metrics Bar */}
            <StreamMetricsBar frames={frames} isPaused={isPaused} />

            {/* Filter and Action Bar */}
            <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] gap-3 text-xs shrink-0">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                {/* Search Input */}
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-[#858585]" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    placeholder="Filter payload or session..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-1 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] placeholder:text-[#6e7681] focus:outline-none focus:border-[#007fd4] text-[11px] font-mono"
                  />
                </div>

                {/* Direction Filter */}
                <select
                  value={directionFilter}
                  onChange={(e) => setDirectionFilter(e.target.value)}
                  className="px-2 py-1 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] focus:outline-none focus:border-[#007fd4] text-[11px] font-mono shrink-0"
                >
                  <option value="all">DIR: ALL</option>
                  <option value="client_to_server">▲ C2S Only</option>
                  <option value="server_to_client">▼ S2C Only</option>
                </select>

                {/* Opcode Filter */}
                <select
                  value={opcodeFilter}
                  onChange={(e) => setOpcodeFilter(e.target.value)}
                  className="px-2 py-1 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] focus:outline-none focus:border-[#007fd4] text-[11px] font-mono shrink-0"
                >
                  <option value="all">OPCODE: ALL</option>
                  <option value="text">TEXT (0x1)</option>
                  <option value="binary">BIN (0x2)</option>
                  <option value="control">CTRL (Ping/Pong/Close)</option>
                </select>
              </div>

              {/* Pause / Resume & Clear */}
              <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0">
                <button
                  onClick={onTogglePause}
                  title={isPaused ? "Resume Stream" : "Pause Stream"}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] font-medium transition ${
                    isPaused
                      ? "bg-[#332a18] text-[#cca700] border border-[#4d3d1f]"
                      : "bg-[#252526] text-[#cccccc] hover:bg-[#333333] border border-[#3c3c3c]"
                  }`}
                >
                  {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                  {isPaused ? "RESUME" : "PAUSE"}
                </button>

                <button
                  onClick={onClearFrames}
                  title="Clear Frame Buffer"
                  className="p-1.5 rounded-[2px] text-[#858585] hover:text-[#f48771] hover:bg-[#2f1b1c] transition border border-transparent hover:border-[#4d282b]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>

                <div className="border-l border-[#2d2d2d] pl-1.5">
                  <ExportDropdown
                    disabled={filteredFrames.length === 0}
                    onExportJson={() => handleExport("json")}
                    onExportCsv={() => handleExport("csv")}
                    title="Export Filtered Frames"
                  />
                </div>
              </div>
            </div>

            {/* Virtualized Frame Rows Feed (Sticky Header + Lockstep Grid) */}
            <div className="flex-1 overflow-hidden relative">
              <VirtualizedFrameTable
                frames={filteredFrames}
                selectedFrame={selectedFrame}
                onSelectFrame={onSelectFrame}
              />
            </div>

            {/* Table Footer Summary (Height aligned with Right Pane Footer) */}
            <div className="h-9 px-3.5 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between text-[11px] font-mono text-[#858585] shrink-0">
              <div className="flex items-center gap-3">
                <span>FILTERED: <strong className="text-[#cccccc] tabular-nums">{filteredFrames.length}</strong></span>
                <span>BUFFERED: <strong className="text-[#cccccc] tabular-nums">{frames.length}</strong> / 500</span>
              </div>
              <div>
                {isPaused ? (
                  <span className="text-[#cca700] font-medium">STREAM PAUSED</span>
                ) : (
                  <span className="text-[#89d185] font-medium">● INGESTION ACTIVE</span>
                )}
              </div>
            </div>
          </div>
        }
        right={
          <div className="flex flex-col min-w-0 h-full overflow-hidden">
            <FrameDetailPane
              frame={selectedFrame || (filteredFrames.length > 0 ? filteredFrames[0] : null)}
              onClose={() => onSelectFrame?.(null as any)}
              onCreateRuleFromFrame={onCreateRuleFromFrame}
            />
          </div>
        }
      />
    </div>
  );
}
