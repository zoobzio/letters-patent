import type { H3Event } from "h3";
import type { Meta, User } from "letters-patent";
import type { Provider } from "letters-patent/sdk";

import { describe, expect, it, vi } from "vitest";
import { SchemaError, defineSchema } from "letters-patent";

import { defineSession } from "../src/session";

const schema = defineSchema({
  scopes: ["docs:read"],
  roles: ["editor"],
  groups: [],
  entitlements: [],
  meta: { name: "string" },
});

type C = (typeof schema)["base"];

const ada = (): User<Meta<C>> => ({
  sub: "user-1",
  scopes: ["docs:read"],
  roles: ["editor"],
  meta: { name: "Ada" },
});

const provider = (resolve: Provider<C>["resolve"]): Provider<C> => ({
  login: async () => {},
  logout: async () => {},
  resolve,
});

const event = {} as H3Event;

describe("defineSession", () => {
  it("answers the user the provider resolves for the request", async () => {
    const construct = vi.fn(() =>
      provider(async (state) => {
        state.current = ada();
      }),
    );
    const session = defineSession(schema, construct);

    await expect(session(event)).resolves.toEqual(ada());
    expect(construct).toHaveBeenCalledExactlyOnceWith(event);
  });

  it("answers null for a request with no session", async () => {
    const session = defineSession(schema, () => provider(async () => {}));
    await expect(session(event)).resolves.toBeNull();
  });

  it("resolves anew on every call", async () => {
    const resolve = vi.fn<Provider<C>["resolve"]>(async (state) => {
      state.current = ada();
    });
    const session = defineSession(schema, () => provider(resolve));

    await session(event);
    await session(event);
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it("rejects a user outside the contract", async () => {
    const session = defineSession(schema, () =>
      provider(async (state) => {
        state.current = { ...ada(), scopes: ["docs:admin" as "docs:read"] };
      }),
    );
    await expect(session(event)).rejects.toThrow(SchemaError);
  });
});
