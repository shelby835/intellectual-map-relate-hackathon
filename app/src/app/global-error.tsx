"use client";
import { LanguageProvider } from "@/lib/i18n/provider";
import ErrorPage from "./error";
import "./globals.css";

export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return <html lang="en"><body><LanguageProvider><ErrorPage {...props} /></LanguageProvider></body></html>;
}
