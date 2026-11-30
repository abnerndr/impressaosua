import { afterEach, describe, expect, it, vi } from "vitest";
import { EvolutionHttpClient } from "./evolution-http.client";

describe("EvolutionHttpClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("envia POST sendText com apikey e body number/text", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ key: { id: "BAE123" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new EvolutionHttpClient({
      baseUrl: "http://evolution.local",
      apiKey: "secret-key",
      instance: "impressaosua",
    });

    const result = await client.sendText({
      number: "5511999999999",
      text: "olá",
    });

    expect(result).toEqual({ ok: true, messageId: "BAE123" });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://evolution.local/message/sendText/impressaosua",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          apikey: "secret-key",
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          number: "5511999999999",
          text: "olá",
          linkPreview: true,
        }),
      }),
    );
  });

  it("retorna ok=false em resposta HTTP de erro", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => "unauthorized",
      }),
    );

    const client = new EvolutionHttpClient({
      baseUrl: "http://evolution.local",
      apiKey: "bad",
      instance: "x",
    });

    const result = await client.sendText({ number: "5511", text: "x" });
    expect(result.ok).toBe(false);
    expect(result.error).toBe("http_401");
  });
});
