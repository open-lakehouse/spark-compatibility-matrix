import { useEffect, useState } from "react";
import type { Data } from "./types";
import { loadCore } from "./lib/data";
import { MatrixView } from "./components/MatrixView";
import { FreshnessView } from "./components/FreshnessView";
import { FeaturesView } from "./components/FeaturesView";
import { ExploreView } from "./components/ExploreView";
import { ReleasesView } from "./components/ReleasesView";
import { PlatformsView } from "./components/PlatformsView";
import { AboutView } from "./components/AboutView";
import { REPO_URL } from "./lib/config";

const TABS = [
  { id: "matrix", label: "Matrix" },
  { id: "freshness", label: "Adoption Lag" },
  { id: "features", label: "Features" },
  { id: "explore", label: "Explore the source" },
  { id: "releases", label: "Release notes" },
  { id: "platforms", label: "Platforms" },
  { id: "about", label: "Method" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function tabFromHash(): Tab {
  const h = window.location.hash.replace("#", "");
  return (TABS.find((t) => t.id === h)?.id ?? "matrix") as Tab;
}

export default function App() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(tabFromHash());

  useEffect(() => { loadCore().then(setData).catch((e: Error) => setError(e.message)); }, []);
  useEffect(() => {
    const on = () => setTab(tabFromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  return (
    <div className="mx-auto max-w-[110rem] px-4 py-6">
      <header className="mb-6">
        <div className="mb-3 flex items-center justify-between gap-4">
          <a
            href="/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <span aria-hidden="true">←</span> Open Lakehouse
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            Source
          </a>
        </div>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          The{" "}
          <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            Spark Matrix
          </span>
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-muted-foreground">
          Which Apache Spark features each managed platform supports, and on which runtime, with
          every cell traced to a primary source. Start from Apache Spark and add the platforms you
          want to compare.
        </p>
        {data && (
          // A short, quiet meta line. The methodology lives on the Method page, so
          // this only carries the counts and the last-updated date.
          <p className="mt-2 text-xs text-muted-foreground">
            Apache Spark {data.meta.latest} · {data.features.filter((f) => !f.vendor_only).length} features · {data.platforms.length} platforms · Last updated {data.meta.generated}
          </p>
        )}
      </header>
      <nav className="mb-5 flex flex-wrap gap-1 border-b border-border" aria-label="Views">
        {TABS.map((t) => (
          <a key={t.id} href={`#${t.id}`} className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === t.id ? "border-primary font-semibold" : "border-transparent text-muted-foreground hover:text-foreground"}`} aria-current={tab === t.id ? "page" : undefined}>
            {t.label}
          </a>
        ))}
      </nav>
      {error && <p className="text-rose-600">Could not load data: {error}</p>}
      {!data && !error && <p>Loading…</p>}
      {data && tab === "matrix" && <MatrixView data={data} />}
      {data && tab === "freshness" && <FreshnessView data={data} />}
      {data && tab === "features" && <FeaturesView data={data} />}
      {tab === "explore" && <ExploreView />}
      {tab === "releases" && <ReleasesView />}
      {data && tab === "platforms" && <PlatformsView data={data} />}
      {data && tab === "about" && <AboutView data={data} />}
    </div>
  );
}
