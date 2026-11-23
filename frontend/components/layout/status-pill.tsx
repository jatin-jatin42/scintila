import React from "react";

interface StatusPillProps {
  status: "healthy" | "unhealthy" | "loading";
  label?: string;
}

export function StatusPill({ status, label }: StatusPillProps) {
  const isHealthy = status === "healthy";
  return (
    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-[#252526] border border-[#2d2d2d] font-mono text-[10px] tracking-wider uppercase text-[#cccccc]">
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isHealthy
            ? "bg-[#89d185]"
            : status === "loading"
            ? "bg-[#cca700]"
            : "bg-[#f48771]"
        }`}
      />
      <span>
        {label || (isHealthy ? "PROXY :8080 READY" : status === "loading" ? "CONNECTING..." : "DISCONNECTED")}
      </span>
    </div>
  );
}
