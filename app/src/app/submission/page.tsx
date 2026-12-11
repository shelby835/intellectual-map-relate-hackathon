import { redirect, notFound } from "next/navigation";
import { submissionEnabled } from "@/lib/submission/config";
export const dynamic = "force-dynamic";
export default function SubmissionPage() { if (!submissionEnabled()) notFound(); redirect("/dashboard"); }
