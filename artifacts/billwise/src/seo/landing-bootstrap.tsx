import { useEffect, useState, type ComponentType } from "react";
import { Router } from "wouter";
import Landing from "@/pages/landing";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

/**
 * The static homepage is rendered into the root during the build. Hydrate that
 * exact tree first, then hand routing to the regular application once mounted.
 */
export function LandingBootstrap({ App }: { App: ComponentType }) {
  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    setAppReady(true);
  }, []);

  if (appReady) return <App />;

  return (
    <Router base={basePath} ssrPath="/">
      <Landing />
    </Router>
  );
}
