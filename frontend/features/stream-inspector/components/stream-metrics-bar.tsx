"use client";

import React, { useMemo } from "react";
import { Frame, Opcode } from "@/domain/frames";
import { Activity, ArrowUpRight, ArrowDownLeft, Zap, Clock } from "lucide-react";

interface StreamMetricsBarProps {
  frames: Frame[];
  isPaused: boolean;
}

export function StreamMetricsBar({ frames, isPaused }: StreamMetricsBarProps) {
  const metrics = useMemo(() => {
    const now = Date.now();
    const windowSec = 30; // 30-second rolling analysis window
    const windowMs = windowSec * 1000;

    let c2sCount = 0;
    let s2cCount = 0;
    let textCount = 0;
    let binCount = 0;
    let pingCount = 0;
    let pongCount = 0;
    let closeCount = 0;
    let totalBytesInWindow = 0;

    // 25 buckets for compact sparkline
    const bucketsC2S = new Array(25).fill(0);
    const bucketsS2C = new Array(25).fill(0);

    // Latency calculation: correlate PONG with matching preceding PING in same session & opposite direction
    let rttMs: number | null = null;
    for (let i = 0; i < frames.length; i++) {
      const pong = frames[i];
      if (pong.opcode !== Opcode.PONG) continue;
      const tPong = new Date(pong.timestamp).getTime();
      const pongPayload = pong.payload_text || "";

      for (let j = i + 1; j < frames.length; j++) {
        const ping = frames[j];
        if (
          ping.opcode === Opcode.PING &&
          ping.session_id === pong.session_id &&
          ping.direction !== pong.direction &&
          (ping.payload_text || "") === pongPayload
        ) {
          const delta = tPong - new Date(ping.timestamp).getTime();
          if (delta >= 0 && delta <= 60000) {
            rttMs = delta;
          }
          break;
        }
      }
      if (rttMs !== null) break;
    }

    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const t = new Date(f.timestamp).getTime();
      const age = now - t;

      // Inside window stats
      if (age >= 0 && age <= windowMs) {
        if (f.direction === "client_to_server") c2sCount++;
        else s2cCount++;

        totalBytesInWindow += f.payload_length || 0;

        if (f.opcode === Opcode.TEXT) textCount++;
        else if (f.opcode === Opcode.BINARY) binCount++;
        else if (f.opcode === Opcode.PING) pingCount++;
        else if (f.opcode === Opcode.PONG) pongCount++;
        else if (f.opcode === Opcode.CLOSE) closeCount++;

        // Bucket index from 0 (oldest) to 24 (newest)
        const bucketIdx = Math.max(0, Math.min(24, 24 - Math.floor(age / 1200)));
        if (f.direction === "client_to_server") {
          bucketsC2S[bucketIdx]++;
        } else {
          bucketsS2C[bucketIdx]++;
        }
      }
    }

    const totalWindowFrames = c2sCount + s2cCount;
    const fps = (totalWindowFrames / windowSec).toFixed(1);
    const throughputKBps = (totalBytesInWindow / windowSec / 1024).toFixed(2);

    // Sparkline points generation (width: 90, height: 16)
    const maxVal = Math.max(1, ...bucketsC2S, ...bucketsS2C);
    const w = 90;
    const h = 16;
    const step = w / 24;

    const pointsC2S = bucketsC2S
      .map((val, idx) => `${(idx * step).toFixed(1)},${(h - (val / maxVal) * (h - 2)).toFixed(1)}`)
      .join(" ");

    const pointsS2C = bucketsS2C
      .map((val, idx) => `${(idx * step).toFixed(1)},${(h - (val / maxVal) * (h - 2)).toFixed(1)}`)
      .join(" ");

    // Protocol proportions
    const textPct = totalWindowFrames ? Math.round((textCount / totalWindowFrames) * 100) : 0;
    const binPct = totalWindowFrames ? Math.round((binCount / totalWindowFrames) * 100) : 0;
    const ctrlPct = totalWindowFrames
      ? Math.round(((pingCount + pongCount + closeCount) / totalWindowFrames) * 100)
      : 0;

    return {
      fps,
      throughputKBps,
      c2sCount,
      s2cCount,
      totalWindowFrames,
      rttMs,
      textPct,
      binPct,
      ctrlPct,
      pointsC2S,
      pointsS2C,
      maxVal,
    };
  }, [frames]);

  return (
    <div className="h-9 px-3.5 border-b border-[#2d2d2d] bg-[#141414] flex items-center gap-4 text-xs font-mono select-none shrink-0 overflow-x-auto overflow-y-hidden whitespace-nowrap">
      {/* 1. Frame Rate */}
      <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
        <Activity className="h-3 w-3 text-[#9cdcfe]" />
        <span className="text-[#858585] text-[10px] uppercase">Rate:</span>
        <span className="text-[#cccccc] font-semibold text-[11px] tabular-nums">
          {metrics.fps} <span className="text-[#858585] font-normal text-[9px]">fps</span>
        </span>
      </div>

      {/* 2. Throughput */}
      <div className="flex items-center gap-1.5 border-l border-[#2d2d2d] pl-4 shrink-0 whitespace-nowrap">
        <Zap className="h-3 w-3 text-[#cca700]" />
        <span className="text-[#858585] text-[10px] uppercase">Throughput:</span>
        <span className="text-[#cccccc] font-semibold text-[11px] tabular-nums">
          {metrics.throughputKBps}{" "}
          <span className="text-[#858585] font-normal text-[9px]">KB/s</span>
        </span>
      </div>

      {/* 3. Ingress / Egress Counts in Window */}
      <div className="flex items-center gap-1.5 border-l border-[#2d2d2d] pl-4 text-[10px] shrink-0 whitespace-nowrap">
        <span className="flex items-center gap-0.5 text-[#9cdcfe] tabular-nums font-semibold">
          <ArrowUpRight className="h-3 w-3" />
          {metrics.c2sCount} <span className="text-[#858585] text-[9px] font-normal">C2S</span>
        </span>
        <span className="text-[#3c3c3c]">/</span>
        <span className="flex items-center gap-0.5 text-[#89d185] tabular-nums font-semibold">
          <ArrowDownLeft className="h-3 w-3" />
          {metrics.s2cCount} <span className="text-[#858585] text-[9px] font-normal">S2C</span>
        </span>
      </div>

      {/* 4. Ping/Pong RTT Latency */}
      <div className="flex items-center gap-1.5 border-l border-[#2d2d2d] pl-4 text-[10px] shrink-0 whitespace-nowrap">
        <Clock className="h-3 w-3 text-[#4ec9b0]" />
        <span className="text-[#858585] text-[9px] uppercase">RTT:</span>
        <span className="text-[#4ec9b0] font-semibold tabular-nums">
          {metrics.rttMs !== null ? `${metrics.rttMs}ms` : "--"}
        </span>
      </div>

      {/* 5. Protocol Ratio Bar */}
      <div className="flex items-center gap-2 border-l border-[#2d2d2d] pl-4 shrink-0 whitespace-nowrap">
        <span className="text-[#858585] text-[9px] uppercase">OPCODE:</span>
        <div className="w-16 h-1.5 bg-[#252526] rounded-[1px] overflow-hidden flex border border-[#3c3c3c]">
          {metrics.textPct > 0 && (
            <div
              style={{ width: `${metrics.textPct}%` }}
              title={`Text: ${metrics.textPct}%`}
              className="bg-[#9cdcfe] h-full"
            />
          )}
          {metrics.binPct > 0 && (
            <div
              style={{ width: `${metrics.binPct}%` }}
              title={`Binary: ${metrics.binPct}%`}
              className="bg-[#c586c0] h-full"
            />
          )}
          {metrics.ctrlPct > 0 && (
            <div
              style={{ width: `${metrics.ctrlPct}%` }}
              title={`Control: ${metrics.ctrlPct}%`}
              className="bg-[#4ec9b0] h-full"
            />
          )}
        </div>
        <span className="text-[9px] text-[#858585] tabular-nums">
          {metrics.textPct}% T
        </span>
      </div>

      {/* 6. 30s Sparkline */}
      <div className="flex items-center gap-1.5 border-l border-[#2d2d2d] pl-4 shrink-0 whitespace-nowrap">
        <div className="relative w-[90px] h-[16px] bg-[#1a1a1a] border border-[#2d2d2d] rounded-[2px] overflow-hidden">
          <svg
            className="w-full h-full"
            viewBox="0 0 90 16"
            preserveAspectRatio="none"
            shapeRendering="geometricPrecision"
          >
            {/* Background Grid Line */}
            <line x1="0" y1="8" x2="90" y2="8" stroke="#252526" strokeWidth="0.5" strokeDasharray="2 2" />

            {/* S2C Curve (Emerald) */}
            <polyline
              fill="none"
              stroke="#89d185"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={metrics.pointsS2C}
            />

            {/* C2S Curve (Cyan) */}
            <polyline
              fill="none"
              stroke="#9cdcfe"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={metrics.pointsC2S}
            />
          </svg>
        </div>
        <span className="text-[9px] text-[#858585] uppercase">30s</span>
      </div>
    </div>
  );
}
