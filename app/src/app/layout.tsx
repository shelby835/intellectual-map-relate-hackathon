import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "@/lib/i18n/provider";

export const metadata: Metadata = {
  title: "Intellectual Map — Wear Your Wisdom.",
  description: "Record, structure, and connect your knowledge.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
