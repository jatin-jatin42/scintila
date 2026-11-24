"use client";

import React from "react";
import { Frame, Opcode } from "@/domain/frames";

export const FRAME_TABLE_GRID =
  "grid grid-cols-[44px_92px_64px_72px_68px_56px_minmax(220px,1fr)] items-center gap-2";

interface FrameRowProps {
  index: number;
  frame: Frame;
  isSelected?: boolean;
  onSelect?: (frame: Frame) => void;
}

export const FrameRow = React.memo(function FrameRow({
  index,
  frame,
  isSelected = false,
  onSelect,
}: FrameRowProps) {
  const isC2S = frame.direction === "client_to_server";

  const getOpcodeBadge = (opcode: number) => {
    switch (opcode) {
      case Opcode.TEXT:
        return (
          <span className="px-1.5 py-0.5 rounded-[2px] text-[9px] font-mono font-medium bg-[#1f2937] text-[#9cdcfe] border border-[#374151]">
            TEXT
          </span>
        );
      case Opcode.BINARY:
        return (
          <span className="px-1.5 py-0.5 rounded-[2px] text-[9px] font-mono font-medium bg-[#2e2638] text-[#c586c0] border border-[#443653]">
            BIN
          </span>
        );
      case Opcode.CLOSE:
        return (
          <span className="px-1.5 py-0.5 rounded-[2px] text-[9px] font-mono font-medium bg-[#332222] text-[#f48771] border border-[#4d3232]">
            CLOSE
          </span>
        );
      case Opcode.PING:
        return (
          <span className="px-1.5 py-0.5 rounded-[2px] text-[9px] font-mono font-medium bg-[#332c1b] text-[#ce9178] border border-[#4d3f28]">
            PING
          </span>
        );
      case Opcode.PONG:
        return (
          <span className="px-1.5 py-0.5 rounded-[2px] text-[9px] font-mono font-medium bg-[#1d2d2a] text-[#4ec9b0] border border-[#29423e]">
            PONG
          </span>
        );
      default:
        return (
          <span className="px-1.5 py-0.5 rounded-[2px] text-[9px] font-mono font-medium bg-[#252526] text-[#858585] border border-[#3c3c3c]">
            CONT
          </span>
        );
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  const formatTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return (
        d.toLocaleTimeString([], {
          hour12: false,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }) +
        "." +
        String(d.getMilliseconds()).padStart(3, "0")
      );
    } catch {
      return isoString;
    }
  };

  return (
    <div
      onClick={() => onSelect?.(frame)}
      className={`${FRAME_TABLE_GRID} group h-7 px-3.5 text-[11px] font-mono select-none cursor-pointer border-b border-[#252526] transition-colors min-w-[660px] ${
        isSelected
          ? "bg-[#2a2d2e] text-white border-l-2 border-l-[#0078d4]"
          : "hover:bg-[#252526] text-[#cccccc]"
      }`}
    >
      {/* ID */}
      <div className="text-[#6e7681] text-[10px] tabular-nums">
        {index + 1}
      </div>

      {/* Timestamp */}
      <div className="text-[#858585] text-[10px] tabular-nums">
        {formatTime(frame.timestamp)}
      </div>

      {/* Direction */}
      <div>
        <span
          className={`font-semibold text-[10px] ${
            isC2S ? "text-[#9cdcfe]" : "text-[#b5cea8]"
          }`}
        >
          {isC2S ? "▲ C2S" : "▼ S2C"}
        </span>
      </div>

      {/* Opcode */}
      <div>{getOpcodeBadge(frame.opcode)}</div>

      {/* Payload Size */}
      <div className="text-[#858585] text-[10px] tabular-nums">
        {formatSize(frame.payload_length)}
      </div>

      {/* Mask Flag */}
      <div>
        {frame.masked ? (
          <span className="text-[9px] px-1 py-0.2 rounded-[2px] bg-[#252526] text-[#858585] border border-[#333333]">
            MASK
          </span>
        ) : (
          <span className="text-[#555555] text-[9px]">-</span>
        )}
      </div>

      {/* Payload Snippet Preview */}
      <div className="min-w-0 truncate text-[#cccccc] group-hover:text-white text-[11px]">
        {frame.payload_text ? (
          <span>{frame.payload_text}</span>
        ) : (
          <span className="text-[#6e7681] italic">&lt;binary {frame.payload_length} bytes&gt;</span>
        )}
      </div>
    </div>
  );
});
