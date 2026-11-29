// /register and /login (v4 parent accounts). Logged-in parents are sent on to /start.
import { Navigate } from "react-router-dom";
import { AuthForm } from "@/components/account/AuthForm";
import { useAuth } from "@/lib/auth";

export function RegisterPage() {
  const token = useAuth((s) => s.token);
  if (token) return <Navigate to="/start" replace />;
  return <AuthForm mode="register" />;
}

export function LoginPage() {
  const token = useAuth((s) => s.token);
  if (token) return <Navigate to="/start" replace />;
  return <AuthForm mode="login" />;
}
