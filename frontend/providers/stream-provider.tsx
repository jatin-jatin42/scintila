"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { Frame } from "@/domain/frames";
import { ChaosRule } from "@/domain/rules";
import { DiagnosticsSummary } from "@/domain/intelligence";
import { SystemStatus, SystemSettingsResponse } from "@/domain/system";
import { useStreamEvents, StreamStats, StreamConnectionStatus } from "@/lib/sse/use-stream-events";
import { apiClient } from "@/lib/api/client";

export interface HealthData {
  status: "healthy" | "unhealthy";
  project: string;
  version: string;
  proxy_target: string;
}

export interface WorkspaceDTO {
  id: string;
  name: string;
  last_active_at: string;
  created_at: string;
  is_active: boolean;
}

export interface WorkspaceListResponse {
  active_workspace_id: string;
  workspaces: WorkspaceDTO[];
}

interface StreamContextType {
  frames: Frame[];
  status: StreamConnectionStatus;
  isPaused: boolean;
  stats: StreamStats;
  togglePause: () => void;
  clearFrames: () => void;
  health: HealthData | null;
  systemStatus: SystemStatus | null;
  settings: SystemSettingsResponse | null;
  rules: ChaosRule[];
  summary: DiagnosticsSummary | null;
  loading: boolean;
  refreshAll: () => Promise<void>;
  addRule: (rule: Omit<ChaosRule, "id"> & { id?: string }) => Promise<ChaosRule>;
  toggleRule: (id: string, enabled: boolean) => Promise<void>;
  deleteRule: (id: string) => Promise<void>;
  updateSettings: (updates: Record<string, any>) => Promise<SystemSettingsResponse>;
  resetSettings: () => Promise<SystemSettingsResponse>;
  runDiagnosticsScan: () => Promise<DiagnosticsSummary>;
  clearAnomalies: () => Promise<void>;
  selectedFrame: Frame | null;
  setSelectedFrame: (frame: Frame | null) => void;
  workspaces: WorkspaceDTO[];
  activeWorkspaceId: string | null;
  createWorkspace: (name?: string) => Promise<WorkspaceDTO>;
  activateWorkspace: (id: string) => Promise<void>;
  deleteWorkspace: (id: string) => Promise<void>;
}

const StreamContext = createContext<StreamContextType | null>(null);

export function StreamProvider({ children }: { children: React.ReactNode }) {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [settings, setSettings] = useState<SystemSettingsResponse | null>(null);
  const [rules, setRules] = useState<ChaosRule[]>([]);
  const [summary, setSummary] = useState<DiagnosticsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedFrame, setSelectedFrame] = useState<Frame | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceDTO[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);

  const stream = useStreamEvents({ bufferCapacity: 500 });

  const refreshAll = useCallback(async () => {
    try {
      setLoading(true);
      const [h, sys, stg, r, s, ws] = await Promise.allSettled([
        apiClient<HealthData>("/api/v1/health"),
        apiClient<SystemStatus>("/api/v1/system/status"),
        apiClient<SystemSettingsResponse>("/api/v1/settings"),
        apiClient<ChaosRule[]>("/api/v1/rules"),
        apiClient<DiagnosticsSummary>("/api/v1/intelligence/summary"),
        apiClient<WorkspaceListResponse>("/api/v1/workspaces"),
      ]);

      if (h.status === "fulfilled") setHealth(h.value);
      if (sys.status === "fulfilled") setSystemStatus(sys.value);
      if (stg.status === "fulfilled") setSettings(stg.value);
      if (r.status === "fulfilled") setRules(r.value);
      if (s.status === "fulfilled") setSummary(s.value);
      if (ws.status === "fulfilled") {
        setWorkspaces(ws.value.workspaces);
        setActiveWorkspaceId(ws.value.active_workspace_id);
      }
    } catch (e) {
      console.error("[StreamProvider] Failed to refresh live data:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  const addRule = useCallback(async (newRule: Omit<ChaosRule, "id"> & { id?: string }) => {
    const created = await apiClient<ChaosRule>("/api/v1/rules", {
      method: "POST",
      body: JSON.stringify(newRule),
    });
    setRules((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
    return created;
  }, []);

  const toggleRule = useCallback(async (id: string, enabled: boolean) => {
    const updated = await apiClient<ChaosRule>(`/api/v1/rules/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    });
    setRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
  }, []);

  const deleteRule = useCallback(async (id: string) => {
    await apiClient(`/api/v1/rules/${id}`, { method: "DELETE" });
    setRules((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const updateSettings = useCallback(async (updates: Record<string, any>) => {
    const updated = await apiClient<SystemSettingsResponse>("/api/v1/settings", {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
    setSettings(updated);
    // Refresh system status to reflect runtime changes
    try {
      const sys = await apiClient<SystemStatus>("/api/v1/system/status");
      setSystemStatus(sys);
    } catch (_) {}
    return updated;
  }, []);

  const resetSettings = useCallback(async () => {
    const res = await apiClient<SystemSettingsResponse>("/api/v1/settings/reset", {
      method: "POST",
    });
    setSettings(res);
    try {
      const sys = await apiClient<SystemStatus>("/api/v1/system/status");
      setSystemStatus(sys);
    } catch (_) {}
    return res;
  }, []);

  const runDiagnosticsScan = useCallback(async () => {
    const res = await apiClient<DiagnosticsSummary>("/api/v1/intelligence/scan", {
      method: "POST",
    });
    setSummary(res);
    return res;
  }, []);

  const clearAnomalies = useCallback(async () => {
    await apiClient("/api/v1/intelligence/anomalies/clear", { method: "POST" });
    setSummary((prev) =>
      prev ? { ...prev, active_anomalies: 0, anomalies: [] } : null
    );
  }, []);

  const createWorkspace = useCallback(
    async (name?: string) => {
      const created = await apiClient<WorkspaceDTO>("/api/v1/workspaces", {
        method: "POST",
        body: JSON.stringify({ name: name || null }),
      });
      stream.clearFrames();
      stream.disconnect();
      stream.connect();
      await refreshAll();
      return created;
    },
    [refreshAll, stream]
  );

  const activateWorkspace = useCallback(
    async (id: string) => {
      await apiClient<WorkspaceDTO>(`/api/v1/workspaces/${id}/activate`, {
        method: "POST",
      });
      stream.clearFrames();
      stream.disconnect();
      stream.connect();
      await refreshAll();
    },
    [refreshAll, stream]
  );

  const deleteWorkspace = useCallback(
    async (id: string) => {
      await apiClient(`/api/v1/workspaces/${id}`, { method: "DELETE" });
      stream.clearFrames();
      stream.disconnect();
      stream.connect();
      await refreshAll();
    },
    [refreshAll, stream]
  );

  useEffect(() => {
    refreshAll();
    const interval = setInterval(refreshAll, 4000);
    return () => clearInterval(interval);
  }, [refreshAll]);

  return (
    <StreamContext.Provider
      value={{
        frames: stream.frames,
        status: stream.status,
        isPaused: stream.isPaused,
        stats: stream.stats,
        togglePause: stream.togglePause,
        clearFrames: stream.clearFrames,
        health,
        systemStatus,
        settings,
        rules,
        summary,
        loading,
        refreshAll,
        addRule,
        toggleRule,
        deleteRule,
        updateSettings,
        resetSettings,
        runDiagnosticsScan,
        clearAnomalies,
        selectedFrame,
        setSelectedFrame,
        workspaces,
        activeWorkspaceId,
        createWorkspace,
        activateWorkspace,
        deleteWorkspace,
      }}
    >
      {children}
    </StreamContext.Provider>
  );
}

export function useStreamContext() {
  const ctx = useContext(StreamContext);
  if (!ctx) {
    throw new Error("useStreamContext must be used within a StreamProvider");
  }
  return ctx;
}
