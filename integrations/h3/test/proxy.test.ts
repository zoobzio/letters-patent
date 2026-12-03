import {
  createApp,
  createRouter,
  eventHandler,
  getHeader,
  getRouterParam,
  readBody,
  sendRedirect,
  setCookie,
  toWebHandler,
} from "h3";
import { describe, expect, it } from "vitest";

import { defineAuthProxy } from "../src/proxy";

/**
 * The server that holds the sign-in: it answers each action with what a
 * provider's would, and says what it was sent.
 */
const upstream = () => {
  const app = createApp();
  const router = createRouter();
  router.use(
    "/api/auth/:action",
    eventHandler(async (event) => {
      switch (getRouterParam(event, "action")) {
        case "login":
          setCookie(event, "letters-patent.flow", "sealed-flow", {
            httpOnly: true,
          });
          return sendRedirect(event, "https://auth.example/authorize", 302);
        case "callback":
          setCookie(event, "letters-patent", "sealed-session", {
            httpOnly: true,
          });
          setCookie(event, "letters-patent.flow", "", { maxAge: 0 });
          return sendRedirect(event, "/docs", 302);
        case "logout":
          return { body: await readBody(event) };
        default:
          return {
            url: event.path,
            cookie: getHeader(event, "cookie") ?? null,
            method: event.method,
            host: getHeader(event, "x-forwarded-host") ?? null,
            proto: getHeader(event, "x-forwarded-proto") ?? null,
          };
      }
    }),
  );
  app.use(router);
  return toWebHandler(app);
};

/** The front end: the proxy under the same path, over the server above. */
const front = (origin: string | (() => string) = "http://api.test") => {
  const serve = upstream();
  const seen: { url: string; redirect?: RequestRedirect }[] = [];
  const app = createApp();
  const router = createRouter();
  router.use(
    "/api/auth/:action",
    defineAuthProxy(origin, {
      fetch: async (input, init) => {
        seen.push({
          url: String(input),
          ...(init?.redirect === undefined ? {} : { redirect: init.redirect }),
        });
        // A server's fetch names its own mode and drops the browser's:
        // nothing an auth route answers by may ride on either header.
        const request = new Request(input, init);
        request.headers.set("sec-fetch-mode", "cors");
        request.headers.delete("accept");
        return serve(request);
      },
    }),
  );
  app.use(router);
  return { handle: toWebHandler(app), seen };
};

describe("defineAuthProxy", () => {
  it("passes a request on to the same path at the origin", async () => {
    const { handle, seen } = front("http://api.test/");
    const response = await handle(
      new Request("https://app.test/api/auth/session?redirect=/docs", {
        // What a host in front of the app sends: the web handler of the
        // test reads neither off the URL.
        headers: {
          host: "app.test",
          "x-forwarded-proto": "https",
          cookie: "letters-patent=sealed-session",
          "sec-fetch-mode": "cors",
        },
      }),
    );

    expect(seen).toEqual([
      {
        url: "http://api.test/api/auth/session?redirect=/docs",
        redirect: "manual",
      },
    ]);
    await expect(response.json()).resolves.toEqual({
      url: "/api/auth/session?redirect=/docs",
      cookie: "letters-patent=sealed-session",
      method: "GET",
      host: "app.test",
      proto: "https",
    });
  });

  it("hands a login's redirect to the browser with its cookie", async () => {
    const { handle } = front();
    const response = await handle(
      new Request("http://app.test/api/auth/login", {
        headers: { "sec-fetch-mode": "navigate" },
      }),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://auth.example/authorize",
    );
    expect(response.headers.getSetCookie()).toEqual([
      expect.stringContaining("letters-patent.flow=sealed-flow"),
    ]);
  });

  it("hands a callback's redirect on with every cookie it sets", async () => {
    const { handle } = front();
    const response = await handle(
      new Request("http://app.test/api/auth/callback?code=c&state=s"),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/docs");
    expect(response.headers.getSetCookie()).toEqual([
      expect.stringContaining("letters-patent=sealed-session"),
      expect.stringContaining("letters-patent.flow=;"),
    ]);
  });

  it("carries the body of a POST", async () => {
    const { handle } = front();
    const response = await handle(
      new Request("http://app.test/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ everywhere: true }),
      }),
    );
    await expect(response.json()).resolves.toEqual({
      body: { everywhere: true },
    });
  });

  it("reads the origin per request when it is a function", async () => {
    const { handle, seen } = front(() => "http://other.test");
    await handle(new Request("http://app.test/api/auth/session"));
    expect(seen[0]?.url).toBe("http://other.test/api/auth/session");
  });

  it("fails for an origin that is no URL", async () => {
    const { handle, seen } = front("");
    const response = await handle(
      new Request("http://app.test/api/auth/session"),
    );
    expect(response.status).toBe(500);
    expect(seen).toEqual([]);
  });
});
