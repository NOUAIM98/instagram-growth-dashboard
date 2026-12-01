import { redirect } from "next/navigation";

// "/" is routed by the proxy (→ /dashboard or /login). This is only a fallback;
// /dashboard itself redirects to /login when there is no session.
export default function Home() {
  redirect("/dashboard");
}
