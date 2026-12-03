import { describe, expect, it } from "vitest";

import { DEFAULT_COOKIE, securityScheme } from "../src/index";

describe("securityScheme", () => {
  it("names the cookie the provider seals the session in", () => {
    expect(securityScheme()).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: DEFAULT_COOKIE,
    });
  });

  it("follows a cookie name of the app's own", () => {
    expect(securityScheme({ name: "session" }).name).toBe("session");
  });
});
