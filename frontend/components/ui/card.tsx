import React from "react";

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <div
      className={`border border-[#2d2d2d] bg-[#1e1e1e] text-[#cccccc] ${className}`}
    >
      {children}
    </div>
  );
}
