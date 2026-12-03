import type { CookieOptions } from "./types";

import { DEFAULT_COOKIE } from "./constant";

/**
 * How a request carries the session, as an OpenAPI security scheme: an API
 * key in the session cookie.
 */
export interface SecurityScheme {
  type: "apiKey";
  in: "cookie";
  name: string;
  description: string;
}

/**
 * The OpenAPI security scheme of an API whose callers sign in through this
 * provider, for the `components.securitySchemes` of its document. The
 * cookie is the one the provider seals the session in, so the document and
 * the server name it from one place.
 *
 * @param cookie - The `cookie` options the provider is given, when it is
 *   given a name of its own.
 */
export const securityScheme = (
  cookie: Pick<CookieOptions, "name"> = {},
): SecurityScheme => ({
  type: "apiKey",
  in: "cookie",
  name: cookie.name ?? DEFAULT_COOKIE,
  description:
    "The session of whoever signed in, as a sealed, HTTP-only cookie.",
});
