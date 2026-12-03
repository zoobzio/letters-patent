import type { EventHandler, H3Event } from "h3";

import {
  createError,
  defineEventHandler,
  getRequestHost,
  getRequestProtocol,
  proxyRequest,
} from "h3";

/** The options of {@link defineAuthProxy}. */
export interface AuthProxyOptions {
  /** The fetch used to reach the server. Injected by tests. */
  fetch?: typeof globalThis.fetch;
}

/**
 * Serve the auth routes of another server as this one's own: each request
 * is passed on to the same path at `origin`, and the answer comes back as
 * it was given — the status, the `Location` of a redirect, and every
 * `Set-Cookie`.
 *
 * It is what a front end mounts when the sign-in lives in a standalone
 * API — where `defineAuthHandlers` is — and the browser should still only
 * ever see one origin. The session cookie is then the front end's own: the
 * browser sends it on every request, a server render included, and the
 * proxy carries it on.
 *
 * ```ts
 * router.use("/api/auth/:action", defineAuthProxy("https://api.example"));
 * ```
 *
 * A redirect is never followed here: a login's 302 to the auth host and a
 * callback's 302 into the app are the browser's to follow, with the
 * cookies each sets. The request's own host and protocol travel as
 * `X-Forwarded-Host` and `X-Forwarded-Proto`, so the server can tell the
 * origin the browser is on.
 *
 * The server builds its redirect URI for the origin the browser reaches
 * it at, which is this one — not its own.
 *
 * @param origin - The origin of the server that hosts the auth routes,
 *   such as `https://api.example`, or a function of the request that
 *   returns it.
 */
export const defineAuthProxy = (
  origin: string | ((event: H3Event) => string),
  options: AuthProxyOptions = {},
): EventHandler => {
  return defineEventHandler(async (event) => {
    const base = typeof origin === "function" ? origin(event) : origin;
    if (!/^https?:\/\//.test(base)) {
      throw createError({
        statusCode: 500,
        statusMessage: "Internal Server Error",
        message: `The origin of the auth routes must be an http(s) URL — got "${base}"`,
      });
    }
    return proxyRequest(event, `${base.replace(/\/+$/, "")}${event.path}`, {
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      fetchOptions: { redirect: "manual" },
      headers: {
        "x-forwarded-host": getRequestHost(event, { xForwardedHost: true }),
        "x-forwarded-proto": getRequestProtocol(event, {
          xForwardedProto: true,
        }),
      },
    });
  });
};
