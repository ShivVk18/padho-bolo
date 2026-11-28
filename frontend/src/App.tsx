import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { isDemoUrl } from "@/lib/mode";
import { AppProvider } from "@/state/AppProvider";
import { useApp } from "@/state/context";
import Checking from "@/pages/Checking";
import Consent from "@/pages/Consent";
import Home from "@/pages/Home";
import Read from "@/pages/Read";
import Result from "@/pages/Result";
import Settings from "@/pages/Settings";
import Setup from "@/pages/Setup";
import Waiting, { Splash } from "@/pages/Waiting";

const Landing = lazy(() => import("./pages/landing/Landing"));
const ProgressPage = lazy(() => import("./pages/ProgressPage"));

const basename = import.meta.env.BASE_URL.replace(/\/$/, "") || "/";

/** Enters demo mode when `?demo=1` appears in the URL during navigation. */
function DemoWatcher() {
  const { search } = useLocation();
  const { demo, enterDemo } = useApp();
  useEffect(() => {
    if (!demo && isDemoUrl(search)) enterDemo();
  }, [search, demo, enterDemo]);
  return null;
}

/** Consent → setup → app. Waits for the engine to be known. */
function Gate({ children, needChild = true }: { children: ReactNode; needChild?: boolean }) {
  const { mode, prefs, demo, children: kids, child } = useApp();
  if (mode === "checking") return <Splash />;
  if (mode === "waiting") return <Waiting />;
  if (!demo && !prefs.consent) return <Navigate to="/consent" replace />;
  if (!needChild) return <>{children}</>;
  if (kids === null) return <Splash />;
  if (!child) return <Navigate to="/setup" replace />;
  return <>{children}</>;
}

/**
 * Gentle cross-fade whenever the screen changes. Opacity only: a transform here would
 * become the containing block for the screens' position:fixed elements (bottom
 * buttons, confetti) and make them jump during the transition.
 */
function ScreenFade({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={pathname}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function AppRoutes() {
  return (
    <>
      <DemoWatcher />
      <ScreenFade>
      <Routes>
        <Route
          path="/about"
          element={
            <Suspense fallback={<Splash />}>
              <Landing />
            </Suspense>
          }
        />
        <Route path="/consent" element={<Consent />} />
        <Route path="/setup" element={<Gate needChild={false}><Setup /></Gate>} />
        <Route path="/" element={<Gate><Home /></Gate>} />
        <Route path="/read" element={<Gate><Read /></Gate>} />
        <Route path="/checking" element={<Gate><Checking /></Gate>} />
        <Route path="/result" element={<Gate><Result /></Gate>} />
        <Route path="/progress" element={<Gate><Suspense fallback={<Splash />}><ProgressPage /></Suspense></Gate>} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </ScreenFade>
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter basename={basename}>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
}
