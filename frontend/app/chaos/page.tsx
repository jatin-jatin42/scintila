"use client";

import React from "react";
import { useStreamContext } from "@/providers/stream-provider";
import { ChaosWorkbench } from "@/features/chaos-studio/components/chaos-workbench";

export default function ChaosPage() {
  const { rules, addRule, toggleRule, deleteRule } = useStreamContext();

  return (
    <div className="h-full w-full overflow-hidden">
      <ChaosWorkbench
        rules={rules}
        onAddRule={addRule}
        onToggleRule={toggleRule}
        onDeleteRule={deleteRule}
      />
    </div>
  );
}
