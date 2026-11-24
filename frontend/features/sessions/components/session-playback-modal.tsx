"use client";

import React, { useEffect, useState } from "react";
import { X, ArrowUpRight, ArrowDownLeft, Film } from "lucide-react";
import { HistoricalFrame, SessionSummary } from "@/domain/sessions";
import { apiClient } from "@/lib/api/client";
import { Badge } from "@/components/ui/badge";
import { ResizableSplitPane } from "@/components/ui/resizable-split-pane";
import { ExportDropdown } from "@/components/ui/export-dropdown";

interface SessionPlaybackModalProps {
  session: SessionSummary | null;
  onClose: () => void;
}

export function SessionPlaybackModal({ session, onClose }: SessionPlaybackModalProps) {
  const [frames, setFrames] = useState<HistoricalFrame[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedFrame, setSelectedFrame] = useState<HistoricalFrame | null>(null);

  useEffect(() => {
    if (!session) return;
    setLoading(true);
    apiClient<HistoricalFrame[]>(`/api/v1/sessions/${session.id}/frames`)
      .then((data) => {
        setFrames(data);
        if (data.length > 0) setSelectedFrame(data[0]);
      })
      .catch((err) => {
        console.error("Failed to load session frames:", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [session]);

  if (!session) return null;

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 font-mono text-xs">
      <div className="relative w-full max-w-6xl h-[82vh] bg-[#1e1e1e] border border-[#2d2d2d] rounded-[2px] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="h-11 flex items-center justify-between px-4 border-b border-[#2d2d2d] bg-[#181818] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Film className="h-4 w-4 text-[#9cdcfe] shrink-0" />
            <span className="font-semibold text-xs text-[#e0e0e0] uppercase tracking-tight">
              Session Playback
            </span>
            <Badge variant={session.status === "closed" ? "blue" : "warning"}>
              {session.status.toUpperCase()}
            </Badge>
            <span className="text-[10px] text-[#858585] truncate">{session.id}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ExportDropdown
              onExportJson={() => {
                window.location.href = `/api/v1/sessions/${session.id}/export?format=json`;
              }}
              onExportCsv={() => {
                window.location.href = `/api/v1/sessions/${session.id}/export?format=csv`;
              }}
              title="Export Session"
            />
            <button
              onClick={onClose}
              className="p-1.5 rounded-[2px] text-[#858585] hover:text-white hover:bg-[#252526] transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Session Metadata Strip */}
        <div className="grid grid-cols-5 border-b border-[#2d2d2d] bg-[#141414] text-[10px] tabular-nums divide-x divide-[#2d2d2d] shrink-0">
          <div className="px-3.5 py-2 min-w-0">
            <span className="text-[#858585] block text-[9px] uppercase">Target Upstream</span>
            <span className="text-[#cccccc] truncate block">{session.target_url}</span>
          </div>
          <div className="px-3.5 py-2">
            <span className="text-[#858585] block text-[9px] uppercase">Duration</span>
            <span className="text-[#cccccc]">{session.duration_ms ? `${session.duration_ms} ms` : "Active"}</span>
          </div>
          <div className="px-3.5 py-2">
            <span className="text-[#858585] block text-[9px] uppercase">Frames (C / S)</span>
            <span className="text-[#9cdcfe] font-semibold">
              {session.frames_c2s} C / {session.frames_s2c} S
            </span>
          </div>
          <div className="px-3.5 py-2">
            <span className="text-[#858585] block text-[9px] uppercase">Volume</span>
            <span className="text-[#cccccc] font-semibold">{formatSize(session.bytes_transferred)}</span>
          </div>
          <div className="px-3.5 py-2">
            <span className="text-[#858585] block text-[9px] uppercase">Close Code</span>
            <span className="text-[#cccccc]">{session.close_code || "None"}</span>
          </div>
        </div>

        {/* Resizable Split Frame List & Payload Inspector */}
        <div className="flex-1 overflow-hidden">
          <ResizableSplitPane
            id="playback"
            defaultSplit={50}
            minLeftPercent={25}
            maxLeftPercent={75}
            left={
              <div className="h-full overflow-auto bg-[#1e1e1e]">
                <div className="min-w-[460px]">
                  {/* Sticky Lockstep Header */}
                  <div className="sticky top-0 z-10 h-7 px-3.5 border-b border-[#2d2d2d] bg-[#181818] grid grid-cols-[40px_60px_minmax(140px,1fr)_64px_64px] items-center gap-2 text-[10px] text-[#858585] uppercase tracking-wider select-none">
                    <div>SEQ</div>
                    <div>DIR</div>
                    <div>PAYLOAD</div>
                    <div>DELTA</div>
                    <div>SIZE</div>
                  </div>

                  {loading ? (
                    <div className="p-6 text-center text-[#858585] text-xs">Loading recorded frames...</div>
                  ) : frames.length === 0 ? (
                    <div className="p-6 text-center text-[#858585] text-xs">
                      No frames recorded for this session.
                    </div>
                  ) : (
                    frames.map((frame) => {
                      const isC2S = frame.direction === "client_to_server";
                      const isSelected = selectedFrame?.id === frame.id;
                      return (
                        <div
                          key={frame.id}
                          onClick={() => setSelectedFrame(frame)}
                          className={`h-8 px-3.5 grid grid-cols-[40px_60px_minmax(140px,1fr)_64px_64px] items-center gap-2 border-b border-[#252526] cursor-pointer transition text-[11px] ${
                            isSelected
                              ? "bg-[#2a2d2e] border-l-2 border-l-[#0078d4] text-white"
                              : "hover:bg-[#252526] text-[#cccccc]"
                          }`}
                        >
                          <div className="text-[#6e7681] text-[10px] tabular-nums">{frame.sequence_num}</div>
                          <div
                            className={`flex items-center gap-1 font-semibold text-[10px] ${
                              isC2S ? "text-[#9cdcfe]" : "text-[#b5cea8]"
                            }`}
                          >
                            {isC2S ? (
                              <ArrowUpRight className="h-3 w-3 text-[#9cdcfe]" />
                            ) : (
                              <ArrowDownLeft className="h-3 w-3 text-[#b5cea8]" />
                            )}
                            {isC2S ? "C2S" : "S2C"}
                          </div>
                          <div className="truncate text-[#cccccc]">
                            {frame.payload_text || "<binary>"}
                          </div>
                          <div className="text-[10px] text-[#858585] tabular-nums">+{frame.delta_ms}ms</div>
                          <div className="text-[10px] text-[#858585] tabular-nums">{formatSize(frame.payload_length)}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            }
            right={
              <div className="h-full p-4 overflow-auto bg-[#181818] space-y-3">
                {selectedFrame ? (
                  <>
                    <div className="flex items-center justify-between border-b border-[#2d2d2d] pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white text-xs">
                          Frame {selectedFrame.sequence_num}
                        </span>
                        <Badge variant={selectedFrame.direction === "client_to_server" ? "blue" : "success"}>
                          {selectedFrame.direction === "client_to_server" ? "Client → Server" : "Server → Client"}
                        </Badge>
                      </div>
                      <span className="text-[#858585] text-[10px] tabular-nums">
                        Delta: +{selectedFrame.delta_ms}ms
                      </span>
                    </div>

                    {selectedFrame.payload_json ? (
                      <div>
                        <span className="text-[#858585] font-medium block mb-1 text-[10px] uppercase tracking-wide">
                          Parsed JSON Payload
                        </span>
                        <pre className="p-3 rounded-[2px] bg-[#1e1e1e] border border-[#2d2d2d] text-[#9cdcfe] text-[11px] overflow-x-auto leading-relaxed">
                          {JSON.stringify(selectedFrame.payload_json, null, 2)}
                        </pre>
                      </div>
                    ) : (
                      <div>
                        <span className="text-[#858585] font-medium block mb-1 text-[10px] uppercase tracking-wide">
                          Raw Payload Text
                        </span>
                        <pre className="p-3 rounded-[2px] bg-[#1e1e1e] border border-[#2d2d2d] text-[#cccccc] text-[11px] overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
                          {selectedFrame.payload_text || "<empty>"}
                        </pre>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="h-full flex items-center justify-center text-[#858585] text-xs">
                    Select a frame to inspect stored payload
                  </div>
                )}
              </div>
            }
          />
        </div>
      </div>
    </div>
  );
}
