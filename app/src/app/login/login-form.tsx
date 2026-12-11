"use client";
import { useLanguage } from "@/lib/i18n/provider";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginForm() {
  const { t, errorText } = useLanguage();
  const [email, setEmail] = useState(""); const [message, setMessage] = useState(""); const [sending, setSending] = useState(false);
  async function signIn(event: React.FormEvent) {
    event.preventDefault(); setSending(true);
    try {
      const { error } = await createClient().auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
      setMessage(error ? error.message : "ログインリンクをメールへ送りました。");
    } catch { setMessage("送信できませんでした。接続を確認して再度お試しください。"); }
    finally { setSending(false); }
  }
  return <main className="auth"><section className="panel"><p className="eyebrow">Intellectual Map</p><h1>Wear Your Wisdom.</h1><p>{t("教養をファッションに。あなたの知識を、あなたの世界の見方へ。")}</p><p>{t("メールに届くリンクで安全にログインします。")}</p><form onSubmit={signIn}><label>{t("メールアドレス")}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label><button disabled={sending}>{sending ? t("送信中…") : t("ログインリンクを送る")}</button></form>{message && <p role="status">{errorText(message)}</p>}</section></main>;
}
