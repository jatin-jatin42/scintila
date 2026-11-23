"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Radio,
  History,
  ShieldAlert,
  Cpu,
  Settings,
  RefreshCw,
  Play,
  Pause,
  Trash2,
  Plus,
  Layers,
} from "lucide-react";
import { useStreamContext } from "@/providers/stream-provider";
import { StatusPill } from "@/components/layout/status-pill";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    health,
    systemStatus,
    rules,
    frames,
    isPaused,
    stats,
    togglePause,
    clearFrames,
    refreshAll,
    loading,
    selectedFrame,
    setSelectedFrame,
    workspaces,
    activeWorkspaceId,
    createWorkspace,
    activateWorkspace,
    deleteWorkspace,
  } = useStreamContext();

  // Global keyboard shortcuts: Space for Pause/Resume, Esc for Deselect
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      const isInput =
        activeElement &&
        (activeElement.tagName === "INPUT" ||
          activeElement.tagName === "TEXTAREA" ||
          activeElement.tagName === "SELECT");

      if (e.key === "Escape") {
        if (selectedFrame) setSelectedFrame(null);
      } else if (e.code === "Space" && !isInput) {
        e.preventDefault();
        togglePause();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedFrame, togglePause, setSelectedFrame]);

  const navItems = [
    {
      section: "OBSERVABILITY",
      links: [
        {
          href: "/",
          label: "Overview Cockpit",
          icon: LayoutDashboard,
          badge: null,
        },
        {
          href: "/inspector",
          label: "Live Inspector",
          icon: Radio,
          badge: frames.length > 0 ? `${frames.length}` : null,
          badgeColor: "bg-[#252526] text-[#9cdcfe] border-[#3c3c3c]",
        },
        {
          href: "/sessions",
          label: "Sessions & Replay",
          icon: History,
          badge: null,
        },
      ],
    },
    {
      section: "RESILIENCE & CHAOS",
      links: [
        {
          href: "/chaos",
          label: "Chaos Studio",
          icon: ShieldAlert,
          badge: rules.filter((r) => r.enabled).length > 0 ? `${rules.filter((r) => r.enabled).length}` : null,
          badgeColor: "bg-[#2a2417] text-[#cca700] border-[#443818]",
        },
        {
          href: "/diagnostics",
          label: "Diagnostics",
          icon: Cpu,
          badge: null,
        },
      ],
    },
    {
      section: "CONFIGURATION",
      links: [
        {
          href: "/settings",
          label: "Proxy Settings",
          icon: Settings,
          badge: null,
        },
      ],
    },
  ];

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getPageTitle = () => {
    switch (pathname) {
      case "/":
        return "Overview Cockpit";
      case "/inspector":
        return "Live Stream Inspector";
      case "/chaos":
        return "Chaos Injection Studio";
      case "/sessions":
        return "Historical Sessions & Replay";
      case "/diagnostics":
        return "Stream Intelligence & Diagnostics";
      case "/settings":
        return "Proxy Engine Configuration";
      default:
        return "Console";
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#1e1e1e] text-[#cccccc] font-mono select-none">
      {/* Left Application Sidebar (VS Code Activity/Side style) */}
      <aside className="w-56 shrink-0 h-full flex flex-col bg-[#181818] border-r border-[#2d2d2d] text-xs">
        {/* Brand Header */}
        <div className="h-10 px-3.5 border-b border-[#2d2d2d] flex items-center justify-between bg-[#181818] shrink-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 bg-[#0078d4] rounded-none inline-block" />
            <span className="font-semibold tracking-wider text-[#e0e0e0] text-xs">
              SCINTILA
            </span>
          </div>
          <span className="text-[9px] px-1 py-0.2 rounded-[2px] bg-[#252526] text-[#858585] border border-[#2d2d2d]">
            v0.1.0
          </span>
        </div>

        {/* Navigation Sections */}
        <div className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
          {navItems.map((group) => (
            <div key={group.section} className="space-y-1">
              <span className="px-2 text-[9px] text-[#6e7681] font-semibold tracking-wider uppercase block">
                {group.section}
              </span>
              <div className="space-y-0.5">
                {group.links.map((link) => {
                  const isActive = pathname === link.href;
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-[2px] text-[11px] font-medium transition ${
                        isActive
                          ? "bg-[#2a2d2e] text-white border-l-2 border-l-[#0078d4]"
                          : "text-[#858585] hover:text-[#cccccc] hover:bg-[#252526]"
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Icon className={`h-3.5 w-3.5 ${isActive ? "text-[#0078d4]" : "text-[#858585]"}`} />
                        <span className="truncate">{link.label}</span>
                      </div>
                      {link.badge && (
                        <span
                          className={`px-1 py-0.2 rounded-[2px] text-[9px] border tabular-nums ${link.badgeColor || "bg-[#252526] text-[#858585] border-[#2d2d2d]"}`}
                        >
                          {link.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Sidebar Topology Summary */}
        <div className="p-3 border-t border-[#2d2d2d] bg-[#181818] text-[10px] space-y-1.5 shrink-0 text-[#858585]">
          <div className="flex items-center justify-between">
            <span>INGRESS</span>
            <span className="text-[#cccccc] font-semibold">:8080</span>
          </div>
          <div className="flex items-center justify-between">
            <span>UPSTREAM</span>
            <span className="text-[#cccccc] truncate max-w-[100px]" title={health?.proxy_target || "ws://localhost:3000"}>
              {health?.proxy_target || ":3000"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>STORAGE</span>
            <span className="text-[#89d185]">POSTGRES :5432</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Header Bar */}
        <header className="h-10 px-4 border-b border-[#2d2d2d] flex items-center justify-between bg-[#1e1e1e] shrink-0 text-xs overflow-x-auto whitespace-nowrap gap-4">
          {/* Breadcrumb Title + Workspace Switcher */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[#858585] text-[11px]">Scintila</span>
              <span className="text-[#555555]">/</span>
              <h1 className="font-semibold text-white text-[11px] tracking-tight">
                {getPageTitle()}
              </h1>
            </div>

            {/* Multi-Session Workspace Switcher */}
            {workspaces.length > 0 && (
              <div className="flex items-center gap-1 border-l border-[#2d2d2d] pl-3">
                <Layers className="h-3 w-3 text-[#9cdcfe]" />
                <select
                  value={activeWorkspaceId || ""}
                  onChange={(e) => activateWorkspace(e.target.value)}
                  className="px-2 py-0.5 bg-[#252526] border border-[#3c3c3c] rounded-[2px] text-[#cccccc] text-[10px] font-mono focus:outline-none focus:border-[#007fd4]"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => createWorkspace()}
                  title="Create New Isolated Workspace Session"
                  className="px-1.5 py-0.5 rounded-[2px] bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] text-[#89d185] text-[10px] flex items-center gap-0.5"
                >
                  <Plus className="h-3 w-3" />
                  New
                </button>
                {activeWorkspaceId && (
                  <button
                    onClick={() => deleteWorkspace(activeWorkspaceId)}
                    title="Delete Current Workspace & All Its Data"
                    className="p-1 rounded-[2px] bg-[#252526] hover:bg-[#2f1b1c] border border-[#3c3c3c] text-[#858585] hover:text-[#f48771]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Quick Controls & Status */}
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 text-[10px] text-[#858585] tabular-nums">
              <span className="text-[#9cdcfe] font-semibold">{stats.c2sCount} C</span>
              <span className="text-[#555555]">/</span>
              <span className="text-[#b5cea8] font-semibold">{stats.s2cCount} S</span>
              <span className="text-[#858585]">({formatBytes(stats.bytesTransferred)})</span>
            </div>

            <StatusPill status={health?.status === "healthy" ? "healthy" : "loading"} />

            <div className="flex items-center gap-1 border-l border-[#2d2d2d] pl-2.5">
              <button
                onClick={togglePause}
                title={isPaused ? "Resume Stream" : "Pause Stream"}
                className={`p-1.5 rounded-[2px] transition ${
                  isPaused
                    ? "bg-[#332a18] text-[#cca700] border border-[#4d3d1f]"
                    : "bg-[#252526] text-[#858585] hover:text-[#cccccc] border border-[#2d2d2d]"
                }`}
              >
                {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              </button>

              <button
                onClick={clearFrames}
                title="Clear Ingested Frames"
                className="p-1.5 rounded-[2px] bg-[#252526] text-[#858585] hover:text-[#f48771] border border-[#2d2d2d] transition"
              >
                <Trash2 className="h-3 w-3" />
              </button>

              <button
                onClick={refreshAll}
                disabled={loading}
                title="Refresh State"
                className="p-1.5 rounded-[2px] bg-[#252526] text-[#858585] hover:text-white border border-[#2d2d2d] transition"
              >
                <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
        </header>

        {/* Dynamic Route Content */}
        <main className="flex-1 overflow-auto bg-[#1e1e1e]">
          {children}
        </main>

        {/* Bottom Technical Status Bar */}
        <footer className="h-7 px-3.5 border-t border-[#2d2d2d] bg-[#141414] flex items-center justify-between text-[10px] text-[#858585] shrink-0 font-mono overflow-x-auto whitespace-nowrap gap-4">
          <div className="flex items-center gap-3">
            <span>
              ENGINE:{" "}
              <strong className="text-[#89d185]">
                :{systemStatus?.proxy_port || 8080}
              </strong>
            </span>
            <span className="text-[#3c3c3c]">|</span>
            <span>
              UPSTREAM:{" "}
              <strong className="text-[#cccccc]">
                {systemStatus?.target_ws_url || health?.proxy_target || "ws://localhost:3000"}
              </strong>
            </span>
            <span className="text-[#3c3c3c]">|</span>
            <span>
              POSTGRESQL:{" "}
              <strong className="text-[#9cdcfe]">
                {systemStatus?.db_size_pretty || "7.7 MB"}
              </strong>{" "}
              <span className="text-[#6e7681]">
                ({systemStatus?.total_sessions || 0} sessions, {systemStatus?.total_frames || 0} frames)
              </span>
            </span>
            <span className="text-[#3c3c3c]">|</span>
            <span>
              CONNS:{" "}
              <strong className="text-[#cccccc]">
                {systemStatus?.active_connections || 0}
              </strong>
            </span>
            <span className="text-[#3c3c3c]">|</span>
            <span>
              BUFFER:{" "}
              <strong className="text-[#cccccc]">
                {frames.length}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2 text-[#6e7681]">
            <span>RFC 6455 L7 PROXY</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
