import { expect, it, vi } from "vitest";

it("uses the authenticated API base for provider requests and the page base for UI assets", async () => {
  const base = "https://api.example.test:8443/jellyfin/";
  vi.stubGlobal("ApiClient", {
    serverId: () => "server",
    getCurrentUserId: () => "user",
    getUrl: (path: string) => new URL(path, base).href,
    accessToken: () => "session-token",
  });
  const send = vi.fn(async (_url: string, _init: RequestInit) =>
    new Response("{}", { headers: { "X-Provider-Type": "application/json" } }),
  );
  vi.stubGlobal("fetch", send);
  const { providerFetch, extension } = await import("./runtime");
  expect(new URL(extension.runtime.getURL("client.css")).origin).toBe(location.origin);

  const provider = "https://api.deepl.com/v2/translate";
  const response = await providerFetch(provider, {
    method: "POST",
    headers: { Authorization: "provider-key" },
    body: "text=toi",
  });
  expect(send).toHaveBeenCalledOnce();
  const [url, init] = send.mock.calls[0];
  expect(url).toBe(base + "EasySubs/Services");
  expect(new Headers(init.headers).get("Authorization")).toBe('MediaBrowser Token="session-token"');
  expect(JSON.parse(String(init.body))).toMatchObject({
    url: provider,
    headers: { authorization: "provider-key" },
    body: "text=toi",
  });
  expect(String(init.body)).not.toContain("session-token");
  expect(response.headers.get("Content-Type")).toBe("application/json");
});
