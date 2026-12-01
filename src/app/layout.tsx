import type { Metadata } from "next";
import AdaptiveCursor from "@/components/adaptive-cursor";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SignalDesk AI — Evidence-backed incident response",
    template: "%s · SignalDesk AI",
  },
  description:
    "Investigate software incidents with specialized AI agents, traceable evidence, and human-reviewed response plans.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="min-h-full">
        <AdaptiveCursor />
        {children}
      </body>
    </html>
  );
}
