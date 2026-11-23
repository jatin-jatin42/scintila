"use client";

import React, { useState, useRef, useEffect } from "react";
import { Download } from "lucide-react";

interface ExportDropdownProps {
  disabled?: boolean;
  onExportJson: () => void;
  onExportCsv: () => void;
  title?: string;
}

export function ExportDropdown({
  disabled = false,
  onExportJson,
  onExportCsv,
  title = "Export Data",
}: ExportDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        title={title}
        className="p-1.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#cccccc] hover:text-white transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center"
      >
        <Download className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 mt-1 w-32 bg-[#252526] border border-[#3c3c3c] rounded-[2px] shadow-lg z-50 py-1 font-mono text-[11px]"
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportJson();
            }}
            className="w-full px-3 py-1.5 text-left text-[#89d185] hover:bg-[#2a2d2e] flex items-center justify-between"
          >
            <span>JSON</span>
            <span className="text-[9px] text-[#858585]">.json</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExportCsv();
            }}
            className="w-full px-3 py-1.5 text-left text-[#ce9178] hover:bg-[#2a2d2e] flex items-center justify-between"
          >
            <span>CSV</span>
            <span className="text-[9px] text-[#858585]">.csv</span>
          </button>
        </div>
      )}
    </div>
  );
}
