import { useCallback } from "react";
import { canGoBack, useLocation, useNavigate } from "@/lib/router";
import { parentOf } from "./shellRules";

/** Back: in-app history first (navigate(-1)), else the logical parent (replace). Never leaves the app. */
export function useGoBack(): () => void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useCallback(() => {
    if (canGoBack()) void navigate(-1);
    else void navigate(parentOf(pathname), { replace: true });
  }, [navigate, pathname]);
}
