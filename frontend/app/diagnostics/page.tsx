"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useStreamContext } from "@/providers/stream-provider";
import { DiagnosticsWorkbench } from "@/features/ai-diagnostics/components/diagnostics-workbench";

export default function DiagnosticsPage() {
  const router = useRouter();
  const { summary, addRule } = useStreamContext();

  return (
    <div className="h-full w-full overflow-hidden">
      <DiagnosticsWorkbench
        summary={summary}
        onApplyPresetRule={async (preset) => {
          await addRule(preset);
          router.push("/chaos");
        }}
      />
    </div>
  );
}
