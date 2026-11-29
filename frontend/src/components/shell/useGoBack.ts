import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { backTarget } from "./shellRules";

/** Back: in-app history first (navigate(-1)), else the logical parent (replace). Never leaves the app. */
export function useGoBack(): () => void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useCallback(() => {
    const target = backTarget(pathname);
    if (target.kind === "history") void navigate(-1);
    else void navigate(target.to, { replace: true });
  }, [navigate, pathname]);
}

