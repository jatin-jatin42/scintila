"use client";

import React, { useRef, useEffect } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Frame } from "@/domain/frames";
import { FrameRow, FRAME_TABLE_GRID } from "./frame-row";

interface VirtualizedFrameTableProps {
  frames: Frame[];
  selectedFrame?: Frame | null;
  onSelectFrame?: (frame: Frame) => void;
}

export function VirtualizedFrameTable({
  frames,
  selectedFrame,
  onSelectFrame,
}: VirtualizedFrameTableProps) {
  const parentRef = useRef<HTMLDivElement>(null);

  const rowVirtualizer = useVirtualizer({
    count: frames.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 28,
    overscan: 20,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

  const prevFirstIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (frames.length > 0 && parentRef.current) {
      const firstId = frames[0].id;
      if (prevFirstIdRef.current && prevFirstIdRef.current !== firstId) {
        if (parentRef.current.scrollTop < 30) {
          parentRef.current.scrollTop = 0;
        }
      }
      prevFirstIdRef.current = firstId;
    }
  }, [frames]);

  return (
    <div
      ref={parentRef}
      className="flex-1 overflow-auto bg-[#1e1e1e] relative w-full h-full"
    >
      {/* Sticky Header inside same horizontal scroll container as rows */}
      <div
        className={`${FRAME_TABLE_GRID} sticky top-0 z-10 h-7 px-3.5 border-b border-[#2d2d2d] bg-[#181818] text-[10px] font-mono text-[#858585] uppercase tracking-wider select-none min-w-[660px]`}
      >
        <div>ID</div>
        <div>TIME</div>
        <div>DIR</div>
        <div>OPCODE</div>
        <div>SIZE</div>
        <div>MASK</div>
        <div>PAYLOAD PREVIEW</div>
      </div>

      {frames.length === 0 ? (
        <div className="h-[calc(100%-28px)] flex flex-col items-center justify-center text-[#858585] font-mono text-xs space-y-1.5 p-6">
          <span className="text-[#cccccc] font-semibold tracking-wider uppercase text-[11px]">
            NO WEBSOCKET FRAMES RECORDED
          </span>
          <p className="text-[10px] text-[#858585] max-w-sm text-center">
            Listening for RFC 6455 traffic on port 8080. Connect a client above to inspect live frames.
          </p>
        </div>
      ) : (
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {virtualItems.map((virtualRow) => {
            const frame = frames[virtualRow.index];
            if (!frame) return null;

            return (
              <div
                key={frame.id || virtualRow.index}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                <FrameRow
                  index={virtualRow.index}
                  frame={frame}
                  isSelected={selectedFrame?.id === frame.id}
                  onSelect={onSelectFrame}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
