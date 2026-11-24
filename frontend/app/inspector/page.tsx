"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useStreamContext } from "@/providers/stream-provider";
import { StreamTimeline } from "@/features/stream-inspector/components/stream-timeline";

export default function InspectorPage() {
  const router = useRouter();
  const {
    frames,
    status,
    isPaused,
    togglePause,
    clearFrames,
    selectedFrame,
    setSelectedFrame,
    addRule,
  } = useStreamContext();

  return (
    <div className="h-full w-full overflow-hidden">
      <StreamTimeline
        frames={frames}
        status={status}
        isPaused={isPaused}
        onTogglePause={togglePause}
        onClearFrames={clearFrames}
        selectedFrame={selectedFrame}
        onSelectFrame={setSelectedFrame}
        onCreateRuleFromFrame={async (action, direction, opcode) => {
          await addRule({
            action: action as any,
            direction: direction as any,
            duration_ms: action === "delay" ? 500 : 0,
            target_opcode: opcode,
            enabled: true,
          });
          router.push("/chaos");
        }}
      />
    </div>
  );
}
