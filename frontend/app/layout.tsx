import type { Metadata } from "next";
import "./globals.css";
import { StreamProvider } from "@/providers/stream-provider";
import { AppShell } from "@/components/layout/app-shell";

export const metadata: Metadata = {
  title: "Scintila | WebSocket & Subscription Chaos Proxy",
  description: "L7 WebSocket & GraphQL Subscription Chaos Proxy & Observability Dashboard",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#181818] text-[#cccccc] antialiased selection:bg-[#264f78] selection:text-white">
        <StreamProvider>
          <AppShell>{children}</AppShell>
        </StreamProvider>
      </body>
    </html>
  );
}
