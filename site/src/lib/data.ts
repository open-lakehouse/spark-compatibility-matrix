import type { Data, Inventory, Release } from "../types";

const base = import.meta.env.BASE_URL;

async function get<T>(name: string): Promise<T> {
  const res = await fetch(`${base}data/${name}`);
  if (!res.ok) throw new Error(`could not load ${name}: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function loadCore(): Promise<Data> {
  const [features, platforms, matrix] = await Promise.all([
    get<{ meta: Data["meta"]; features: Data["features"] }>("features.json"),
    get<{ platforms: Data["platforms"] }>("platforms.json"),
    get<Data["matrix"]>("matrix.json"),
  ]);
  return { features: features.features, meta: features.meta, platforms: platforms.platforms, matrix };
}

let releases: Promise<Release[]> | null = null;
export function loadReleases(): Promise<Release[]> {
  releases ??= get<{ releases: Release[] }>("releases.json").then((d) => d.releases);
  return releases;
}

let inventory: Promise<Inventory> | null = null;
export function loadInventory(): Promise<Inventory> {
  inventory ??= get<Inventory>("inventory.json");
  return inventory;
}
