"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";

interface ResizableSplitPaneProps {
  id?: string;
  left: React.ReactNode;
  right: React.ReactNode;
  defaultSplit?: number; // e.g. 50 (%)
  minLeftPercent?: number; // e.g. 20 (%)
  maxLeftPercent?: number; // e.g. 80 (%)
  className?: string;
}

export function ResizableSplitPane({
  id,
  left,
  right,
  defaultSplit = 50,
  minLeftPercent = 20,
  maxLeftPercent = 80,
  className = "",
}: ResizableSplitPaneProps) {
  const [splitRatio, setSplitRatio] = useState<number>(defaultSplit);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Restore saved split ratio from localStorage
  useEffect(() => {
    if (id && typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(`scintila:split:${id}`);
        if (saved) {
          const val = parseFloat(saved);
          if (!isNaN(val) && val >= minLeftPercent && val <= maxLeftPercent) {
            setSplitRatio(val);
          }
        }
      } catch (_) {}
    }
  }, [id, minLeftPercent, maxLeftPercent]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      setIsDragging(true);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width <= 0) return;

        const offsetX = moveEvent.clientX - rect.left;
        const percentage = (offsetX / rect.width) * 100;
        const clamped = Math.max(minLeftPercent, Math.min(maxLeftPercent, percentage));
        setSplitRatio(clamped);
      };

      const handlePointerUp = () => {
        setIsDragging(false);
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        document.body.style.userSelect = "";
        document.body.style.cursor = "";

        // Persist ratio
        setSplitRatio((current) => {
          if (id && typeof window !== "undefined") {
            try {
              localStorage.setItem(`scintila:split:${id}`, current.toFixed(2));
            } catch (_) {}
          }
          return current;
        });
      };

      document.body.style.userSelect = "none";
      document.body.style.cursor = "col-resize";
      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
    },
    [id, minLeftPercent, maxLeftPercent]
  );

  const handleDoubleClick = () => {
    setSplitRatio(defaultSplit);
    if (id && typeof window !== "undefined") {
      try {
        localStorage.setItem(`scintila:split:${id}`, defaultSplit.toString());
      } catch (_) {}
    }
  };

  return (
    <div
      ref={containerRef}
      className={`h-full w-full flex overflow-hidden select-none ${className}`}
    >
      {/* Left Sub-Window */}
      <div
        style={{ width: `${splitRatio}%` }}
        className="h-full flex flex-col min-w-0 overflow-hidden shrink-0"
      >
        {left}
      </div>

      {/* VS Code Style Draggable Splitter Handle */}
      <div
        onPointerDown={handlePointerDown}
        onDoubleClick={handleDoubleClick}
        title="Drag to resize panes | Double-click to reset (1:1)"
        className={`group relative w-1.5 shrink-0 h-full cursor-col-resize z-20 flex items-center justify-center transition-colors ${
          isDragging ? "bg-[#0078d4]" : "bg-[#252526] hover:bg-[#0078d4]/80"
        }`}
      >
        {/* Subtle center grip dot line */}
        <div className="w-[1px] h-6 bg-[#3c3c3c] group-hover:bg-white/70 transition-colors" />
      </div>

      {/* Right Sub-Window */}
      <div
        style={{ width: `${100 - splitRatio}%` }}
        className="h-full flex flex-col min-w-0 overflow-hidden flex-1"
      >
        {right}
      </div>
    </div>
  );
}
