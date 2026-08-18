import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Social Ad Generator",
  description: "Generate a copy-ready, platform-formatted social ad in seconds.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
