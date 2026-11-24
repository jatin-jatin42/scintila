"use client";

import React, { useEffect, useState } from "react";
import { Film, RefreshCw } from "lucide-react";
import { ExportDropdown } from "@/components/ui/export-dropdown";
import { Badge } from "@/components/ui/badge";
import { SessionSummary } from "@/domain/sessions";
import { apiClient } from "@/lib/api/client";
import { SessionPlaybackModal } from "./session-playback-modal";

export function SessionsWorkbench() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedSession, setSelectedSession] = useState<SessionSummary | null>(null);

  const fetchSessions = async () => {
    try {
      setLoading(true);
      const data = await apiClient<SessionSummary[]>("/api/v1/sessions?limit=50");
      setSessions(data);
    } catch (err) {
      console.error("Failed to load sessions:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge variant="success">ACTIVE</Badge>;
      case "closed":
        return <Badge variant="blue">CLOSED</Badge>;
      case "zombie":
        return <Badge variant="warning">ZOMBIE</Badge>;
      case "aborted":
        return <Badge variant="danger">ABORTED</Badge>;
      default:
        return <Badge variant="muted">{status.toUpperCase()}</Badge>;
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#1e1e1e] font-mono text-xs">
      {/* Top Bar */}
      <div className="h-9 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[#e0e0e0] uppercase tracking-tight text-[11px]">
            Spooled Proxy Sessions (PostgreSQL 16)
          </span>
          <span className="text-[10px] text-[#858585] tabular-nums">
            {sessions.length} SESSIONS PERSISTED
          </span>
        </div>

        <button
          onClick={fetchSessions}
          disabled={loading}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#2d2d2d] text-[#858585] hover:text-white text-[10px]"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          REFRESH
        </button>
      </div>

      {/* Unified Scrollable Table (Sticky Header + Lockstep Grid) */}
      <div className="flex-1 overflow-auto bg-[#1e1e1e]">
        <div className="min-w-[880px]">
          {/* Sticky Table Column Headers */}
          <div className="sticky top-0 z-10 h-7 px-4 border-b border-[#2d2d2d] bg-[#181818] grid grid-cols-[minmax(140px,1.2fr)_84px_minmax(180px,1.6fr)_120px_80px_80px_80px_120px] items-center gap-3 text-[10px] text-[#858585] uppercase tracking-wider select-none">
            <div>SESSION ID</div>
            <div>STATUS</div>
            <div>TARGET URL</div>
            <div>FRAMES (C / S)</div>
            <div>DURATION</div>
            <div>VOLUME</div>
            <div>STORAGE</div>
            <div className="text-right">ACTION</div>
          </div>

          {sessions.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-[#858585] space-y-1.5 p-6">
              <span className="text-[#cccccc] font-semibold tracking-wider uppercase text-[11px]">
                NO HISTORICAL SESSIONS FOUND
              </span>
              <p className="text-[10px] text-[#858585] max-w-sm text-center">
                Sessions and frames are automatically flushed to PostgreSQL via the batch spooler.
              </p>
            </div>
          ) : (
            sessions.map((sess) => (
              <div
                key={sess.id}
                onClick={() => setSelectedSession(sess)}
                className="h-9 px-4 grid grid-cols-[minmax(140px,1.2fr)_84px_minmax(180px,1.6fr)_120px_80px_80px_80px_120px] items-center gap-3 border-b border-[#252526] hover:bg-[#252526] cursor-pointer transition-colors text-[11px]"
              >
                <div className="font-semibold text-[#9cdcfe] truncate font-mono">
                  {sess.id}
                </div>
                <div>{getStatusBadge(sess.status)}</div>
                <div className="text-[#cccccc] truncate">
                  {sess.target_url}
                </div>
                <div className="tabular-nums">
                  <span className="text-[#9cdcfe]">{sess.frames_c2s} C</span>
                  <span className="text-[#6e7681]"> / </span>
                  <span className="text-[#b5cea8]">{sess.frames_s2c} S</span>
                </div>
                <div className="text-[#858585] tabular-nums">
                  {sess.duration_ms ? `${sess.duration_ms}ms` : "Active"}
                </div>
                <div className="text-[#858585] tabular-nums">
                  {formatBytes(sess.bytes_transferred)}
                </div>
                <div>
                  {sess.is_recorded ? (
                    <span className="text-[9px] px-1.5 py-0.5 rounded-[2px] bg-[#1e2a22] text-[#89d185] border border-[#294230]">
                      SPOOLED
                    </span>
                  ) : (
                    <span className="text-[#555555] text-[10px]">-</span>
                  )}
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <ExportDropdown
                    onExportJson={() => {
                      window.location.href = `/api/v1/sessions/${sess.id}/export?format=json`;
                    }}
                    onExportCsv={() => {
                      window.location.href = `/api/v1/sessions/${sess.id}/export?format=csv`;
                    }}
                    title="Export Session"
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSession(sess);
                    }}
                    className="px-2.5 py-1 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#2d2d2d] text-[#cccccc] text-[10px] inline-flex items-center gap-1.5 transition"
                  >
                    <Film className="h-3 w-3 text-[#9cdcfe]" />
                    REPLAY
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Table Footer */}
      <div className="h-9 px-4 border-t border-[#2d2d2d] bg-[#181818] flex items-center justify-between text-[11px] font-mono text-[#858585] shrink-0">
        <span>PERSISTED SESSIONS: <strong className="text-[#9cdcfe] tabular-nums">{sessions.length}</strong></span>
        <span className="text-[#89d185]">POSTGRESQL SPOOLER SYNCHRONIZED</span>
      </div>

      {/* Session Replay Modal */}
      {selectedSession && (
        <SessionPlaybackModal
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
        />
      )}
    </div>
  );
}
