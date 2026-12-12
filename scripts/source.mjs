import { readFile } from "node:fs/promises";

export async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(65000), cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

export async function fetchTable() {
  const { data_url } = JSON.parse(await readFile("header.json", "utf8"));
  const url = new URL(data_url);
  if (url.origin !== "https://script.google.com" || !url.pathname.endsWith("/exec")) throw Error("Unexpected table source");
  const raw = await getJson(url);
  if (!Array.isArray(raw)) throw Error("Expected chart array");
  return { checked: new Date().toISOString(), rows: raw };
}
