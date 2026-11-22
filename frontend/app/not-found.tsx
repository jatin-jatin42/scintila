import React from "react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="h-full flex flex-col items-center justify-center p-6 bg-[#1e1e1e] text-[#cccccc] font-mono text-xs">
      <h2 className="text-sm font-semibold text-white mb-2">404 - Page Not Found</h2>
      <p className="text-[#858585] mb-4">The requested view or resource does not exist.</p>
      <Link
        href="/inspector"
        className="px-3 py-1 bg-[#252526] hover:bg-[#333333] border border-[#3c3c3c] rounded-[2px] text-white"
      >
        Return to Inspector
      </Link>
    </div>
  );
}
