"use client";

import React, { useEffect, useState } from "react";
import { History, Film, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SessionSummary } from "@/domain/sessions";
import { apiClient } from "@/lib/api/client";

interface SessionsListProps {
  onSelectSession: (session: SessionSummary) => void;
}

export function SessionsList({ onSelectSession }: SessionsListProps) {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchSessions = async () => {
    try {
      setLoading(true);
      const data = await apiClient<SessionSummary[]>("/api/v1/sessions?limit=25");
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
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  return (
    <div className="rounded-[2px] border border-[#2d2d2d] bg-[#1e1e1e] p-3 space-y-3">
      <div className="flex items-center justify-between border-b border-[#2d2d2d] pb-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#9cdcfe]" />
          <h3 className="text-xs font-semibold text-[#e0e0e0] font-mono tracking-tight uppercase">
            Historical WebSocket Sessions
          </h3>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-[#858585] font-mono tabular-nums">
            {sessions.length} Sessions Spooled
          </span>
          <button
            onClick={fetchSessions}
            disabled={loading}
            className="p-1 rounded-[2px] text-[#858585] hover:text-white hover:bg-[#252526] transition"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {sessions.length === 0 ? (
        <div className="py-6 text-center text-[#858585] text-xs font-mono">
          No historical proxy sessions recorded in PostgreSQL yet.
        </div>
      ) : (
        <div className="overflow-x-auto font-mono text-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#2d2d2d] text-[#858585] text-[10px] uppercase tracking-wider">
                <th className="py-2 px-2.5 font-medium">Session ID</th>
                <th className="py-2 px-2.5 font-medium">Status</th>
                <th className="py-2 px-2.5 font-medium">Target URL</th>
                <th className="py-2 px-2.5 font-medium">Frames (C2S/S2C)</th>
                <th className="py-2 px-2.5 font-medium">Duration</th>
                <th className="py-2 px-2.5 font-medium">Volume</th>
                <th className="py-2 px-2.5 font-medium text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252526]">
              {sessions.map((sess) => (
                <tr
                  key={sess.id}
                  className="hover:bg-[#252526] transition-colors group cursor-pointer"
                  onClick={() => onSelectSession(sess)}
                >
                  <td className="py-2 px-2.5">
                    <span className="text-[#9cdcfe] font-semibold">{sess.id.slice(0, 8)}...</span>
                  </td>
                  <td className="py-2 px-2.5">{getStatusBadge(sess.status)}</td>
                  <td className="py-2 px-2.5 text-[#cccccc] max-w-[180px] truncate">
                    {sess.target_url}
                  </td>
                  <td className="py-2 px-2.5 tabular-nums">
                    <span className="text-[#9cdcfe]">{sess.frames_c2s}</span>
                    <span className="text-[#6e7681]"> / </span>
                    <span className="text-[#b5cea8]">{sess.frames_s2c}</span>
                  </td>
                  <td className="py-2 px-2.5 text-[#858585] tabular-nums">
                    {sess.duration_ms ? `${sess.duration_ms}ms` : "-"}
                  </td>
                  <td className="py-2 px-2.5 text-[#858585] tabular-nums">
                    {formatBytes(sess.bytes_transferred)}
                  </td>
                  <td className="py-2 px-2.5 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSession(sess);
                      }}
                      className="px-2 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#2d2d2d] text-[#cccccc] transition text-[10px] font-mono flex items-center gap-1 ml-auto"
                    >
                      <Film className="h-3 w-3 text-[#9cdcfe]" />
                      Replay
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
