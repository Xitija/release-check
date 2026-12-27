import type { Metadata } from "next";
import { ReleaseProvider } from "./store";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReleaseCheck — release checklist",
  description: "A clear path from planned to shipped.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body><ReleaseProvider>{children}</ReleaseProvider></body>
    </html>
  );
}
