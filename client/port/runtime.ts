// Adapted from EasySubs playground/src/chromeShim.ts. Only the live background is loaded.
import { subtitleCache } from "./cache";
import type { Api } from "./types";

const api = (window as Window & { ApiClient?: Api }).ApiClient!;
const prefix = "easysubs:" + api.serverId() + ":" + api.getCurrentUserId() + ":";
const cache = subtitleCache(prefix);
const root = new URL("../EasySubs/ui/", document.baseURI);
const listeners = new Set<Parameters<typeof chrome.runtime.onMessage.addListener>[0]>();
let background: Promise<unknown> | undefined;

async function sendMessage(message: unknown, callback?: (answer: unknown) => void) {
  background ??= import("@pages/background/index");
  await background;
  const reply = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ error: "EasySubs service timeout" }), 120000);
    const done = (result: unknown) => {
      clearTimeout(timer);
      resolve(structuredClone(result));
    };
    for (const listener of listeners) listener(structuredClone(message), { id: "easysubs" }, done);
  });
  callback?.(reply);
  return reply;
}

type Items = Record<string, unknown>;
const keys = () =>
  Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((k) => k.slice(prefix.length));
const respond = <T>(value: T, callback?: (value: T) => void) =>
  new Promise<T>((resolve) => {
    queueMicrotask(() => {
      callback?.(value);
      resolve(value);
    });
  });

const local = {
  get(input?: string | string[] | Items | null, callback?: (items: Items) => void) {
    const defaults = input && typeof input === "object" && !Array.isArray(input) ? input : {};
    const names =
      input == null ? keys() : typeof input === "string" ? [input] : Array.isArray(input) ? input : Object.keys(input);
    if (names.length && names.every(cache.handles)) return cache.get(names);
    const result = { ...defaults };
    for (const name of names) {
      const value = localStorage.getItem(prefix + name);
      if (value !== null) result[name] = JSON.parse(value);
    }
    return respond(result, callback);
  },
  set(items: Items, callback?: () => void) {
    if (Object.keys(items).every(cache.handles)) return cache.update(Object.entries(items));
    for (const [name, value] of Object.entries(items)) {
      if (value !== undefined) localStorage.setItem(prefix + name, JSON.stringify(value));
    }
    return respond(undefined, callback);
  },
  remove(input: string | string[], callback?: () => void) {
    const names = typeof input === "string" ? [input] : input;
    if (names.every(cache.handles)) return cache.update(names.map((name) => [name, undefined]));
    for (const name of names) localStorage.removeItem(prefix + name);
    return respond(undefined, callback);
  },
};

export const extension = {
  runtime: {
    id: "easysubs",
    sendMessage,
    getURL: (path: string) => new URL(path, root).href,
    onMessage: { addListener: (fn: Parameters<typeof chrome.runtime.onMessage.addListener>[0]) => listeners.add(fn) },
  },
  storage: {
    local,
    onChanged: {
      addListener(fn: (changes: Items, area: string) => void) {
        window.addEventListener("storage", (e) => {
          if (!e.key?.startsWith(prefix) || !e.newValue) return;
          fn({ [e.key.slice(prefix.length)]: { newValue: JSON.parse(e.newValue) } }, "local");
        });
      },
    },
  },
};

export async function providerFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init);
  const url = new URL(req.url);
  if (
    url.protocol !== "https:" ||
    url.origin === location.origin ||
    [
      "localhost",
      "127.0.0.1",
      "api.lingualeo.com",
      "puzzle-english.com",
      "en.wiktionary.org",
      "upload.wikimedia.org",
    ].includes(url.hostname)
  )
    return fetch(req);
  // Local and user-configured Ollama endpoints must originate from the client.
  if (url.pathname === "/api/tags" || (url.pathname === "/v1/chat/completions" && url.hostname !== "api.openai.com"))
    return fetch(req);
  const target = new URL("../Services", root);
  if (new URL(api.getUrl("EasySubs/Services")).origin !== target.origin) throw new Error("Different Jellyfin server");
  const result = await fetch(target, {
    method: "POST",
    signal: req.signal,
    headers: { "Content-Type": "application/json", Authorization: `MediaBrowser Token="${api.accessToken()}"` },
    body: JSON.stringify({
      url: req.url,
      method: req.method,
      headers: Object.fromEntries(req.headers),
      body: req.body ? await req.text() : null,
    }),
  });
  if (!result.headers.has("X-Provider-Type") && !result.ok) throw new Error("EasySubs service HTTP " + result.status);
  const headers = new Headers(result.headers);
  headers.set("Content-Type", headers.get("X-Provider-Type") || "application/octet-stream");
  return new Response(result.body, { headers, status: result.status, statusText: result.statusText });
}
