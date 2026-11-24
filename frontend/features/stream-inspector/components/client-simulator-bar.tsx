"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Zap, XCircle, Send, CheckCircle2, ChevronDown, ChevronUp, Save, Trash2, Plus } from "lucide-react";
import { apiClient } from "@/lib/api/client";

export interface ClientPreset {
  id: string;
  name: string;
  subprotocol: string;
  payload: string;
  description?: string | null;
  is_system?: boolean;
}

interface ClientSimulatorBarProps {
  defaultProxyUrl?: string;
}

export function ClientSimulatorBar({
  defaultProxyUrl = "ws://localhost:8080/intgr8/subscriptions",
}: ClientSimulatorBarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [targetUrl, setTargetUrl] = useState(defaultProxyUrl);
  const [subprotocol, setSubprotocol] = useState("graphql-transport-ws");
  const [status, setStatus] = useState<"disconnected" | "connecting" | "connected">("disconnected");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [payloadText, setPayloadText] = useState<string>(
    JSON.stringify({ type: "connection_init", payload: {} }, null, 2)
  );

  // Configurable Presets & Recent Input History (top 7)
  const [presets, setPresets] = useState<ClientPreset[]>([]);
  const [recentUrls, setRecentUrls] = useState<{ id: string; value: string }[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("");
  const [isAddingPreset, setIsAddingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState("");
  const [savingPreset, setSavingPreset] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);

  const fetchPresetsAndHistory = useCallback(async () => {
    try {
      const [presetData, historyData] = await Promise.allSettled([
        apiClient<ClientPreset[]>("/api/v1/presets"),
        apiClient<{ id: string; value: string }[]>("/api/v1/history?input_type=socket_url&limit=7"),
      ]);
      if (presetData.status === "fulfilled") setPresets(presetData.value);
      if (historyData.status === "fulfilled") setRecentUrls(historyData.value);
    } catch (err) {
      console.error("[ClientSimulatorBar] Failed to load presets/history:", err);
    }
  }, []);

  useEffect(() => {
    fetchPresetsAndHistory();
  }, [fetchPresetsAndHistory]);

  // Sync default URL if changed externally
  useEffect(() => {
    if (status === "disconnected") {
      setTargetUrl(defaultProxyUrl);
    }
  }, [defaultProxyUrl, status]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.close(1000, "Component unmounted");
      }
    };
  }, []);

  const handleConnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }

    // Record user's Socket URL into DB history (top latest 7)
    if (targetUrl.trim()) {
      apiClient("/api/v1/history", {
        method: "POST",
        body: JSON.stringify({ input_type: "socket_url", value: targetUrl.trim() }),
      })
        .then(() =>
          apiClient<{ id: string; value: string }[]>("/api/v1/history?input_type=socket_url&limit=7")
        )
        .then((rows) => setRecentUrls(rows))
        .catch(() => {});
    }

    setStatus("connecting");
    setStatusMessage("Opening RFC 6455 socket to " + targetUrl);

    try {
      const protocols = subprotocol && subprotocol !== "none" ? [subprotocol] : [];
      const ws = new WebSocket(targetUrl, protocols);
      socketRef.current = ws;

      ws.onopen = () => {
        setStatus("connected");
        setStatusMessage("Connected to Scintila Ingress Proxy");
        // Automatically send connection_init for graphql-transport-ws / graphql-ws
        if (subprotocol.includes("graphql")) {
          const initPayload = JSON.stringify({ type: "connection_init", payload: {} });
          ws.send(initPayload);
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.type === "connection_ack") {
            setStatusMessage("Handshake complete (connection_ack received)");
          } else if (parsed.type === "error") {
            setStatusMessage(`GraphQL error: ${JSON.stringify(parsed.payload || parsed)}`);
          } else {
            setStatusMessage(`Received ${parsed.type || "frame"} (${event.data.length} bytes)`);
          }
        } catch {
          setStatusMessage(`Received frame (${event.data.length} bytes)`);
        }
      };

      ws.onerror = () => {
        setStatusMessage("WebSocket connection failed. Verify proxy (:8080) and upstream (:1032) are listening.");
      };

      ws.onclose = (event) => {
        setStatus("disconnected");
        setStatusMessage(
          `Socket closed: code ${event.code}${event.reason ? ` (${event.reason})` : ""}${
            event.code === 1006 ? " - Connection dropped or target upstream unreachable" : ""
          }`
        );
        socketRef.current = null;
      };
    } catch (err: any) {
      setStatus("disconnected");
      setStatusMessage(`Connection error: ${err.message}`);
    }
  }, [targetUrl, subprotocol]);

  const handleDisconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.close(1000, "User disconnected");
      socketRef.current = null;
    }
    setStatus("disconnected");
    setStatusMessage("Disconnected by user");
  }, []);

  const handleSend = useCallback(() => {
    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      setStatusMessage("Cannot send: socket is not open");
      return;
    }
    try {
      socketRef.current.send(payloadText);
      setStatusMessage(`Sent ${payloadText.length} bytes to proxy`);
    } catch (err: any) {
      setStatusMessage(`Send failed: ${err.message}`);
    }
  }, [payloadText]);

  const handleSelectPreset = (id: string) => {
    setSelectedPresetId(id);
    const found = presets.find((p) => p.id === id);
    if (found) {
      setPayloadText(found.payload);
      if (status === "disconnected" && found.subprotocol) {
        setSubprotocol(found.subprotocol);
      }
    }
  };

  const handleSaveNewPreset = async () => {
    if (!newPresetName.trim()) return;
    try {
      setSavingPreset(true);
      const created = await apiClient<ClientPreset>("/api/v1/presets", {
        method: "POST",
        body: JSON.stringify({
          name: newPresetName.trim(),
          subprotocol,
          payload: payloadText,
        }),
      });
      setPresets((prev) => [...prev, created]);
      setSelectedPresetId(created.id);
      setNewPresetName("");
      setIsAddingPreset(false);
    } catch (err) {
      console.error("Failed to create preset:", err);
    } finally {
      setSavingPreset(false);
    }
  };

  const handleUpdateSelectedPreset = async () => {
    if (!selectedPresetId) return;
    try {
      setSavingPreset(true);
      const updated = await apiClient<ClientPreset>(`/api/v1/presets/${selectedPresetId}`, {
        method: "PATCH",
        body: JSON.stringify({
          subprotocol,
          payload: payloadText,
        }),
      });
      setPresets((prev) => prev.map((p) => (p.id === selectedPresetId ? updated : p)));
      setStatusMessage(`Updated preset "${updated.name}"`);
    } catch (err) {
      console.error("Failed to update preset:", err);
    } finally {
      setSavingPreset(false);
    }
  };

  const handleDeleteSelectedPreset = async () => {
    if (!selectedPresetId) return;
    try {
      await apiClient(`/api/v1/presets/${selectedPresetId}`, { method: "DELETE" });
      setPresets((prev) => prev.filter((p) => p.id !== selectedPresetId));
      setSelectedPresetId("");
    } catch (err) {
      console.error("Failed to delete preset:", err);
    }
  };

  return (
    <div className="border-b border-[#2d2d2d] bg-[#1a1a1a] text-xs font-mono">
      {/* Top Banner Bar */}
      <div className="h-9 px-3.5 flex items-center justify-between bg-[#181818] border-b border-[#2d2d2d]">
        <div className="flex items-center gap-2 min-w-0 overflow-hidden">
          <div className="flex items-center gap-1.5 font-semibold text-[#cccccc] text-[11px] shrink-0">
            <Zap className="h-3.5 w-3.5 text-[#dcdcaa]" />
            <span>SOCKET TEST CLIENT</span>
          </div>

          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-[#252526] border border-[#3c3c3c] text-[10px] shrink-0">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status === "connected"
                  ? "bg-[#89d185]"
                  : status === "connecting"
                  ? "bg-[#cca700] animate-pulse"
                  : "bg-[#858585]"
              }`}
            />
            <span className="uppercase text-[#cccccc]">
              {status === "connected"
                ? "CONNECTED (:8080)"
                : status === "connecting"
                ? "CONNECTING..."
                : "DISCONNECTED"}
            </span>
          </div>

          {statusMessage && (
            <span className="text-[10px] text-[#858585] truncate max-w-sm" title={statusMessage}>
              {statusMessage}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status === "connected" ? (
            <button
              onClick={handleDisconnect}
              className="flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#442326] hover:bg-[#592b30] text-[#f48771] border border-[#6e353b] text-[11px] transition"
            >
              <XCircle className="h-3 w-3" />
              Disconnect
            </button>
          ) : (
            <button
              onClick={handleConnect}
              disabled={status === "connecting"}
              className="flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#1e3a2f] hover:bg-[#284d3e] text-[#89d185] border border-[#386b55] text-[11px] transition disabled:opacity-50"
            >
              <CheckCircle2 className="h-3 w-3" />
              {status === "connecting" ? "Connecting..." : "Connect Client"}
            </button>
          )}

          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-1 rounded-[2px] text-[#858585] hover:text-[#cccccc] transition"
            title={isOpen ? "Collapse Test Console" : "Expand Test Console"}
          >
            {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Expanded Controls Console */}
      {isOpen && (
        <div className="p-3.5 bg-[#181818] space-y-2.5 border-b border-[#2d2d2d]">
          <div className="flex items-center gap-2.5">
            <div className="flex-1 flex items-center gap-1.5 min-w-0">
              <label className="text-[10px] uppercase text-[#858585] shrink-0">Socket URL:</label>
              <input
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                disabled={status === "connected"}
                className="w-full px-2.5 py-1 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] text-[11px] focus:outline-none focus:border-[#007fd4] disabled:opacity-60 font-mono"
              />
              {recentUrls.length > 0 && (
                <select
                  value=""
                  disabled={status === "connected"}
                  onChange={(e) => {
                    if (e.target.value) setTargetUrl(e.target.value);
                  }}
                  title="Recent Socket URLs (Latest 7)"
                  className="px-1.5 py-1 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#9cdcfe] text-[10px] font-mono focus:outline-none focus:border-[#007fd4] max-w-[110px] shrink-0 disabled:opacity-50"
                >
                  <option value="">Recent ({recentUrls.length})</option>
                  {recentUrls.map((h) => (
                    <option key={h.id} value={h.value}>
                      {h.value}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label className="text-[10px] uppercase text-[#858585]">Subprotocol:</label>
              <select
                value={subprotocol}
                onChange={(e) => setSubprotocol(e.target.value)}
                disabled={status === "connected"}
                className="px-2.5 py-1 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] text-[11px] focus:outline-none focus:border-[#007fd4] disabled:opacity-60 font-mono"
              >
                <option value="graphql-transport-ws">graphql-transport-ws</option>
                <option value="graphql-ws">graphql-ws (legacy)</option>
                <option value="none">none (raw RFC 6455)</option>
              </select>
            </div>
          </div>

          {/* Quick Presets Dropdown & Send Bar */}
          <div className="flex items-start gap-2.5">
            <div className="flex-1 space-y-1.5 min-w-0">
              <div className="flex items-center justify-between text-[10px] text-[#858585] gap-2">
                <span className="shrink-0">PAYLOAD (JSON / GRAPHQL):</span>

                <div className="flex items-center gap-1.5 min-w-0">
                  <select
                    value={selectedPresetId}
                    onChange={(e) => handleSelectPreset(e.target.value)}
                    className="px-2 py-0.5 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#9cdcfe] text-[10px] font-mono focus:outline-none focus:border-[#007fd4] max-w-[180px]"
                  >
                    <option value="">-- Select Preset --</option>
                    {presets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setIsAddingPreset(!isAddingPreset)}
                    title="Save current payload as new preset"
                    className="px-1.5 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] text-[#89d185] border border-[#3c3c3c] text-[10px] flex items-center gap-0.5 shrink-0"
                  >
                    <Plus className="h-3 w-3" />
                    Save
                  </button>

                  {selectedPresetId && (
                    <>
                      <button
                        type="button"
                        onClick={handleUpdateSelectedPreset}
                        disabled={savingPreset}
                        title="Update selected preset with current payload"
                        className="px-1.5 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] text-[#cca700] border border-[#3c3c3c] text-[10px] flex items-center gap-0.5 shrink-0"
                      >
                        <Save className="h-3 w-3" />
                        Update
                      </button>

                      <button
                        type="button"
                        onClick={handleDeleteSelectedPreset}
                        title="Delete selected preset"
                        className="p-0.5 rounded-[2px] bg-[#252526] hover:bg-[#2f1b1c] text-[#858585] hover:text-[#f48771] border border-[#3c3c3c] shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Inline Create Preset Bar */}
              {isAddingPreset && (
                <div className="flex items-center gap-1.5 p-1.5 bg-[#1e1e1e] border border-[#0078d4] rounded-[2px]">
                  <input
                    type="text"
                    placeholder="Preset name (e.g. Subscribe Order Updates)..."
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    className="flex-1 px-2 py-0.5 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-white text-[10px] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveNewPreset}
                    disabled={savingPreset || !newPresetName.trim()}
                    className="px-2 py-0.5 bg-[#0e639c] hover:bg-[#1177bb] text-white text-[10px] rounded-[2px] font-semibold disabled:opacity-50"
                  >
                    {savingPreset ? "Saving..." : "Create"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddingPreset(false)}
                    className="px-1.5 py-0.5 text-[#858585] hover:text-white text-[10px]"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <textarea
                rows={3}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-[#1e1e1e] border border-[#3c3c3c] rounded-[2px] text-[#ce9178] text-[11px] font-mono focus:outline-none focus:border-[#007fd4] resize-y leading-relaxed"
              />
            </div>

            <div className="pt-4 shrink-0">
              <button
                onClick={handleSend}
                disabled={status !== "connected"}
                className="h-[68px] px-4 flex flex-col items-center justify-center gap-1 rounded-[2px] bg-[#0e639c] hover:bg-[#1177bb] text-white text-[11px] font-medium transition disabled:opacity-40 disabled:cursor-not-allowed border border-[#1177bb]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
