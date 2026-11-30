"use client";
// Router seam: the small slice of the react-router API the screens were written against
// (Link, NavLink, Navigate, useNavigate, useLocation, useParams, useBlocker), implemented on
// next/navigation. Screens import from "@/lib/router" so they did not change in the migration.
// Unit tests alias this module to src/test/router-adapter.tsx (plain react-router in memory).
//
// Next.js has no location state, no history index and no navigation blocker, so this module adds:
//  - location state: kept in memory per URL (lost on a full reload, like an in-memory router);
//  - an in-app history stack in sessionStorage (does the top-bar back have somewhere to go?);
//  - blockers: navigate()/<Link> consult them first; browser/hardware back is intercepted by a
//    popstate listener installed before Next's own (src/instrumentation-client.ts), steps forward again
//    and asks (the "पढ़ना रोकें?" dialog).
import NextLink from "next/link";
import { useParams as useNextParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  canGoBack,
  guarded,
  installPopGuard,
  markPop,
  markReplace,
  pathOf,
  previousPath,
  registerBlocker,
  suspendBlocker,
  track,
  type BlockerArgs,
  type BlockerFunction,
} from "./navGuard";
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";

export interface Location {
  pathname: string;
  search: string;
  hash: string;
  state: unknown;
  key: string;
}

export interface NavigateOptions {
  replace?: boolean;
  state?: unknown;
}

export type NavigateFunction = (to: string | number, opts?: NavigateOptions) => void;

// ---------------------------------------------------------------- location state
const stateByUrl = new Map<string, unknown>();

function rememberState(to: string, state: unknown) {
  if (state === undefined) return;
  stateByUrl.set(to, state);
  stateByUrl.set(pathOf(to), state);
}

export { canGoBack };
export type { BlockerArgs, BlockerFunction };
export type Blocker =
  | { state: "unblocked"; proceed?: undefined; reset?: undefined }
  | { state: "blocked"; proceed: () => void; reset: () => void };

export function useBlocker(shouldBlock: BlockerFunction): Blocker {
  const id = useId();
  const fnRef = useRef(shouldBlock);
  useEffect(() => {
    fnRef.current = shouldBlock;
  });
  const [pending, setPending] = useState<{ go: () => void } | null>(null);
  useEffect(() => {
    installPopGuard();
    return registerBlocker(id, { fn: (a) => fnRef.current(a), block: (go) => setPending({ go }) });
  }, [id]);
  return useMemo<Blocker>(
    () =>
      pending
        ? {
            state: "blocked",
            proceed: () => {
              setPending(null);
              // never re-block this navigation: the blocker returns once the URL has changed
              suspendBlocker(id);
              pending.go();
            },
            reset: () => setPending(null),
          }
        : { state: "unblocked" },
    [pending, id],
  );
}

// ---------------------------------------------------------------- hooks
/** Keeps the history stack in step with the URL. Rendered once by the app shell. */
export function NavigationTracker() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    installPopGuard();
    track(pathname, search);
    // Location state belongs to one visit: forget it when leaving that URL.
    return () => {
      stateByUrl.delete(pathname + search);
      stateByUrl.delete(pathname);
    };
  }, [pathname, search]);
  return null;
}

export function useNavigate(): NavigateFunction {
  const router = useRouter();
  return useCallback(
    (to: string | number, opts: NavigateOptions = {}) => {
      if (typeof to === "number") {
        const go = () => {
          markPop();
          window.history.go(to);
        };
        if (!guarded(previousPath(), go)) go();
        return;
      }
      const go = () => {
        rememberState(to, opts.state);
        markReplace(!!opts.replace);
        if (opts.replace) router.replace(to);
        else router.push(to);
      };
      if (!guarded(pathOf(to), go)) go();
    },
    [router],
  );
}

export function useLocation(): Location {
  const pathname = usePathname() ?? "/";
  const params = useSearchParams();
  const qs = params?.toString() ?? "";
  const search = qs ? `?${qs}` : "";
  return useMemo(
    () => ({
      pathname,
      search,
      hash: "",
      state: stateByUrl.get(pathname + search) ?? stateByUrl.get(pathname) ?? null,
      key: pathname + search,
    }),
    [pathname, search],
  );
}

export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>(): T {
  const p = useNextParams() ?? {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(p)) out[k] = decodeURIComponent(Array.isArray(v) ? v.join("/") : String(v));
  return out as T;
}

// ---------------------------------------------------------------- components
type AnchorProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "className"> & {
  to: string;
  replace?: boolean;
  state?: unknown;
  children?: ReactNode;
};

export const Link = forwardRef<HTMLAnchorElement, AnchorProps & { className?: string }>(function Link(
  { to, replace, state, onClick, children, ...rest },
  ref,
) {
  const router = useRouter();
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const go = () => {
      rememberState(to, state);
      markReplace(!!replace);
      if (replace) router.replace(to);
      else router.push(to);
    };
    if (guarded(pathOf(to), go)) {
      e.preventDefault();
      return;
    }
    rememberState(to, state);
    markReplace(!!replace);
  };
  return (
    <NextLink ref={ref} href={to} replace={replace} onClick={handle} {...rest}>
      {children}
    </NextLink>
  );
});

type NavLinkProps = Omit<AnchorProps, "children"> & {
  end?: boolean;
  className?: string | ((s: { isActive: boolean }) => string);
  children?: ReactNode | ((s: { isActive: boolean }) => ReactNode);
};

export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(function NavLink({ end, className, to, children, ...rest }, ref) {
  const pathname = usePathname() ?? "/";
  const isActive = end ? pathname === pathOf(to) : pathname === pathOf(to) || pathname.startsWith(pathOf(to) + "/");
  const cls = typeof className === "function" ? className({ isActive }) : className;
  return (
    <Link ref={ref} to={to} className={cls} aria-current={isActive ? "page" : undefined} {...rest}>
      {typeof children === "function" ? children({ isActive }) : children}
    </Link>
  );
});

/** Redirect on render (client). */
export function Navigate({ to, replace, state }: { to: string; replace?: boolean; state?: unknown }) {
  const navigate = useNavigate();
  useEffect(() => {
    navigate(to, { replace, state });
  }, [navigate, to, replace, state]);
  return null;
}
