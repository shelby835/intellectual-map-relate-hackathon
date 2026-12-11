import { redirect } from "next/navigation";
import { submissionEnabled } from "@/lib/submission/config";
import LoginForm from "./login-form";
export const dynamic = "force-dynamic";
export default function LoginPage() { if (submissionEnabled()) redirect("/submission"); return <LoginForm />; }
