"use client";

import React from "react";
import { SessionsWorkbench } from "@/features/sessions/components/sessions-workbench";

export default function SessionsPage() {
  return (
    <div className="h-full w-full overflow-hidden">
      <SessionsWorkbench />
    </div>
  );
}
