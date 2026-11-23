import React from "react";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger" | "blue" | "muted";
  className?: string;
}

export function Badge({ children, variant = "default", className = "" }: BadgeProps) {
  const variants = {
    default: "bg-[#2d2d2d] text-[#cccccc] border-[#3c3c3c]",
    muted: "bg-[#252526] text-[#858585] border-[#2d2d2d]",
    success: "bg-[#1e2a22] text-[#89d185] border-[#294230]",
    warning: "bg-[#2a2417] text-[#cca700] border-[#443818]",
    danger: "bg-[#2f1b1c] text-[#f48771] border-[#4d282b]",
    blue: "bg-[#1b2738] text-[#9cdcfe] border-[#263c58]",
  };

  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.2 rounded-[2px] font-mono text-[9px] tracking-wider uppercase font-medium border ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
