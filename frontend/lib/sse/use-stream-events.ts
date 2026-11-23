"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Frame, Opcode, SessionLifecycleEvent } from "@/domain/frames";

export type StreamConnectionStatus = "connecting" | "connected" | "disconnected";

export interface StreamStats {
  totalFrames: number;
  c2sCount: number;
  s2cCount: number;
  bytesTransferred: number;
}

export interface UseStreamEventsOptions {
  bufferCapacity?: number;
  autoConnect?: boolean;
}

export function useStreamEvents({
  bufferCapacity = 500,
  autoConnect = true,
}: UseStreamEventsOptions = {}) {
  const [frames, setFrames] = useState<Frame[]>([]);
  const [activeSessions, setActiveSessions] = useState<Map<string, SessionLifecycleEvent>>(new Map());
  const [status, setStatus] = useState<StreamConnectionStatus>("disconnected");
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [stats, setStats] = useState<StreamStats>({
    totalFrames: 0,
    c2sCount: 0,
    s2cCount: 0,
    bytesTransferred: 0,
  });

  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  const eventSourceRef = useRef<EventSource | null>(null);
  const pendingFramesRef = useRef<Frame[]>([]);
  const rafIdRef = useRef<number | null>(null);

  // Batched state flusher using requestAnimationFrame
  const scheduleBatchFlush = useCallback(() => {
    if (rafIdRef.current !== null) return;

    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      if (pendingFramesRef.current.length === 0) return;

      const newFrames = pendingFramesRef.current;
      pendingFramesRef.current = [];

      setFrames((prev) => {
        const combined = [...newFrames, ...prev];
        return combined.slice(0, bufferCapacity);
      });

      setStats((prev) => {
        let addedC2S = 0;
        let addedS2C = 0;
        let addedBytes = 0;

        for (const f of newFrames) {
          if (f.direction === "client_to_server") addedC2S++;
          else addedS2C++;
          addedBytes += f.payload_length;
        }

        return {
          totalFrames: prev.totalFrames + newFrames.length,
          c2sCount: prev.c2sCount + addedC2S,
          s2cCount: prev.s2cCount + addedS2C,
          bytesTransferred: prev.bytesTransferred + addedBytes,
        };
      });
    });
  }, [bufferCapacity]);

  const connect = useCallback(() => {
    if (eventSourceRef.current) return;

    setStatus("connecting");
    const es = new EventSource("/api/v1/stream/events");
    eventSourceRef.current = es;

    es.addEventListener("connected", () => {
      setStatus("connected");
    });

    es.addEventListener("open", () => {
      setStatus("connected");
    });

    es.addEventListener("frame", (event: MessageEvent) => {
      if (isPausedRef.current) return;
      try {
        const frameData = JSON.parse(event.data) as Frame;
        pendingFramesRef.current.push(frameData);
        scheduleBatchFlush();
      } catch (err) {
        console.error("[useStreamEvents] Failed to parse frame event:", err);
      }
    });

    es.addEventListener("session_started", (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as SessionLifecycleEvent;
        setActiveSessions((prev) => {
          const next = new Map(prev);
          next.set(data.session_id, data);
          return next;
        });
      } catch (err) {
        console.error("[useStreamEvents] Failed to parse session_started:", err);
      }
    });

    es.addEventListener("session_closed", (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as SessionLifecycleEvent;
        setActiveSessions((prev) => {
          const next = new Map(prev);
          next.delete(data.session_id);
          return next;
        });
      } catch (err) {
        console.error("[useStreamEvents] Failed to parse session_closed:", err);
      }
    });

    es.onerror = () => {
      setStatus("disconnected");
      es.close();
      eventSourceRef.current = null;
      // Exponential auto-reconnect
      setTimeout(() => {
        if (!eventSourceRef.current && autoConnect) {
          connect();
        }
      }, 3000);
    };
  }, [autoConnect, scheduleBatchFlush]);

  const disconnect = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    setStatus("disconnected");
  }, []);

  const clearFrames = useCallback(() => {
    pendingFramesRef.current = [];
    setFrames([]);
  }, []);

  const togglePause = useCallback(() => {
    setIsPaused((p) => !p);
  }, []);

  useEffect(() => {
    if (autoConnect) {
      connect();
    }
    return () => {
      disconnect();
    };
  }, [autoConnect, connect, disconnect]);

  return {
    frames,
    activeSessions,
    status,
    isPaused,
    stats,
    connect,
    disconnect,
    clearFrames,
    togglePause,
  };
}
