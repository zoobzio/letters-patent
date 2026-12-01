import type { KitConfig } from "../src/types";

import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { generate } from "../src/build";
import { InvalidConfigError, InvalidPresetError } from "../src/error";
import { merge, noClaims } from "../src/merge";
import { readPreset } from "../src/preset";
import { resolveKit } from "../src/resolve";
import { writeOutput } from "../src/write";

const GOOGLE = {
  issuer: "https://accounts.google.com",
  authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  token_endpoint: "https://oauth2.googleapis.com/token",
  jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  claims_supported: ["sub", "email", "roles", "plan", "seats", "org"],
};

let work: string;

/** Writes the documents of a project and returns its root. */
const project = async (
  name: string,
  documents: Record<string, unknown> = {},
): Promise<string> => {
  const root = join(work, name);
  await mkdir(root, { recursive: true });
  await writeFile(join(root, "package.json"), JSON.stringify({ name }));
  for (const [file, document] of Object.entries(documents)) {
    await writeFile(join(root, file), JSON.stringify(document));
  }
  return root;
};

/** Builds a config into `<root>/<outDir>`. */
const built = async (root: string, config: KitConfig): Promise<void> => {
  await writeOutput(await generate(config, { cwd: root }), root);
};

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), "patent-preset-"));

  // The base preset: no resource of its own, scopes in the config.
  const base = await project("base", {
    "claims.json": {
      id_token: {
        email: { essential: true },
        roles: { values: ["admin"] },
        plan: { values: ["free", "pro"] },
        seats: null,
      },
    },
    "google.json": GOOGLE,
  });
  await built(base, {
    scopes: ["users:read", "users:write"],
    claims: "./claims.json",
    issuers: { google: "./google.json" },
    describe: {
      scopes: { "users:read": "View users", "users:write": "Change users" },
      roles: { admin: "Full control" },
      claims: { plan: "The plan" },
    },
    types: { seats: "number" },
    outDir: "out",
  });

  // A second preset, built on the first.
  const feature = await project("feature");
  await built(feature, {
    presets: ["../base/out"],
    scopes: ["billing:manage"],
    outDir: "out",
  });

  // An app, with the base preset installed as a package and as a sub-path.
  const app = await project("app", {
    "resource.json": {
      resource: "https://app.example",
      authorization_servers: ["https://accounts.google.com"],
      scopes_supported: ["docs:read", "users:read"],
      bearer_methods_supported: ["header"],
    },
    "claims.json": {
      id_token: {
        name: null,
        roles: { essential: true, values: ["editor", "admin"] },
        plan: { essential: true, values: ["free", "pro"] },
        org: { essential: true },
      },
    },
  });
  const installed = join(app, "node_modules/@fixture/base");
  await mkdir(installed, { recursive: true });
  await writeFile(
    join(installed, "package.json"),
    JSON.stringify({
      name: "@fixture/base",
      type: "module",
      exports: {
        "./config": "./out/config.mjs",
        "./manifest": "./out/manifest.mjs",
        "./issuers": "./out/issuers.mjs",
        "./issuers/*": "./out/issuers/*.mjs",
        "./nested/config": "./out/config.mjs",
        "./nested/manifest": "./out/manifest.mjs",
        "./nested/issuers": "./out/issuers.mjs",
        "./nested/issuers/*": "./out/issuers/*.mjs",
      },
    }),
  );
  await cp(join(base, "out"), join(installed, "out"), { recursive: true });
});

afterAll(async () => {
  await rm(work, { recursive: true, force: true });
});

describe("a build with no resource", () => {
  it("takes its scopes from the config and writes no resource.json", async () => {
    const output = await generate(
      { scopes: ["a:read"] },
      { cwd: join(work, "base") },
    );
    expect(output.files.map((file) => file.path)).not.toContain(
      "resource.json",
    );
    const index = output.files.find((file) => file.path === "index.d.mts");
    expect(index?.contents).toContain('export type Scope =\n  | "a:read";');
  });

  it("raises no warning about authorization servers", async () => {
    const kit = await resolveKit(
      { scopes: ["a:read"], issuers: { google: "./google.json" } },
      { cwd: join(work, "base") },
    );
    expect(kit.resource).toBeUndefined();
    expect(kit.warnings).toEqual([]);
  });

  it("rejects scopes beside a resource, and scopes that are not tokens", async () => {
    const cwd = join(work, "app");
    await expect(
      resolveKit({ resource: "./resource.json", scopes: ["a"] }, { cwd }),
    ).rejects.toThrow(/scopes cannot be set beside resource/);
    await expect(resolveKit({ scopes: ["a b"] }, { cwd })).rejects.toThrow(
      InvalidConfigError,
    );
    await expect(resolveKit({ scopes: ["a", "a"] }, { cwd })).rejects.toThrow(
      /repeats a/,
    );
    await expect(
      resolveKit({ presets: [""] as string[] }, { cwd }),
    ).rejects.toThrow(/presets must be a list/);
  });
});

describe("readPreset", () => {
  it("reads a build back as the layer it was built from", async () => {
    const { layer, files } = await readPreset(join(work, "app"), "../base/out");
    expect(layer.preset).toBe("../base/out");
    expect(layer.scopes).toEqual(["users:read", "users:write"]);
    expect(layer.claims).toEqual({
      requested: [
        { name: "email", essential: true },
        { name: "roles", essential: false, values: ["admin"] },
        { name: "plan", essential: false, values: ["free", "pro"] },
        { name: "seats", essential: false },
      ],
      roles: ["admin"],
      groups: [],
      entitlements: [],
      profile: ["email"],
      meta: {
        plan: { values: ["free", "pro"], optional: true },
        seats: "number?",
      },
    });
    expect(layer.describe).toEqual({
      scopes: { "users:read": "View users", "users:write": "Change users" },
      roles: { admin: "Full control" },
      claims: { plan: "The plan" },
    });
    expect(layer.issuers.map((issuer) => issuer.id)).toEqual(["google"]);
    expect(layer.issuers[0]?.caps.refresh).toBe(true);
    expect(files.map((file) => file.slice(work.length))).toEqual([
      "/base/out/config.mjs",
      "/base/out/manifest.mjs",
      "/base/out/issuers.mjs",
      "/base/out/issuers/google.mjs",
    ]);
  });

  it("resolves a package, and a sub-path of one, from the project", async () => {
    const root = join(work, "app");
    const pkg = await readPreset(root, "@fixture/base");
    const nested = await readPreset(root, "@fixture/base/nested");
    expect(pkg.layer.scopes).toEqual(["users:read", "users:write"]);
    expect(nested.layer.scopes).toEqual(pkg.layer.scopes);
    expect(nested.layer.issuers).toEqual(pkg.layer.issuers);
  });

  it("says what is wrong with a preset that is no build", async () => {
    const root = join(work, "app");
    await expect(readPreset(root, "@fixture/missing")).rejects.toThrow(
      /does not export "\.\/config"/,
    );
    await expect(readPreset(root, "../feature")).rejects.toThrow(
      /is not a kit build; there is no .*config\.mjs/,
    );
    const broken = await project("broken");
    await writeFile(join(broken, "config.mjs"), "export const contract = 1;");
    await expect(readPreset(root, "../broken")).rejects.toThrow(
      InvalidPresetError,
    );
    await expect(readPreset(root, "../broken")).rejects.toThrow(
      /does not export a contract/,
    );
  });
});

describe("a build with presets", () => {
  it("puts the preset under the project", async () => {
    const root = join(work, "app");
    const kit = await resolveKit(
      {
        presets: ["@fixture/base"],
        resource: "./resource.json",
        claims: "./claims.json",
        describe: {
          scopes: { "docs:read": "Read docs", "users:read": "See who is here" },
        },
      },
      { cwd: root },
    );

    expect(kit.contract).toEqual({
      scopes: ["users:read", "users:write", "docs:read"],
      roles: ["admin", "editor"],
      groups: [],
      entitlements: [],
      meta: { plan: ["free", "pro"], seats: "number?", org: "string" },
    });
    // The resource supports every scope, and is otherwise the project's own.
    expect(kit.resource).toEqual({
      resource: "https://app.example",
      authorization_servers: ["https://accounts.google.com"],
      scopes_supported: ["users:read", "users:write", "docs:read"],
      bearer_methods_supported: ["header"],
    });
    expect(kit.claims.requested).toEqual([
      { name: "email", essential: true },
      { name: "roles", essential: true, values: ["admin", "editor"] },
      { name: "plan", essential: true, values: ["free", "pro"] },
      { name: "seats", essential: false },
      { name: "name", essential: false },
      { name: "org", essential: true },
    ]);
    expect(kit.manifest.scopes).toEqual([
      { id: "users:read", name: "Users Read", description: "See who is here" },
      { id: "users:write", name: "Users Write", description: "Change users" },
      { id: "docs:read", name: "Docs Read", description: "Read docs" },
    ]);
    expect(kit.manifest.roles[0]?.description).toBe("Full control");
    expect(kit.issuers.map((issuer) => issuer.id)).toEqual(["google"]);
    expect(kit.warnings).toEqual([
      expect.stringMatching(/standard claim name/),
    ]);
    expect(kit.documents.map((path) => path.slice(root.length))).toEqual([
      "/node_modules/@fixture/base/out/config.mjs",
      "/node_modules/@fixture/base/out/manifest.mjs",
      "/node_modules/@fixture/base/out/issuers.mjs",
      "/node_modules/@fixture/base/out/issuers/google.mjs",
      "/resource.json",
      "/claims.json",
    ]);
  });

  it("carries a preset of a preset, and takes a shared one once", async () => {
    const feature = await readPreset(join(work, "app"), "../feature/out");
    expect(feature.layer.scopes).toEqual([
      "users:read",
      "users:write",
      "billing:manage",
    ]);
    expect(feature.layer.issuers.map((issuer) => issuer.id)).toEqual([
      "google",
    ]);
    expect(
      await readFile(join(work, "feature/out/index.mjs"), "utf8"),
    ).toContain("billing:manage");

    const kit = await resolveKit(
      { presets: ["../base/out", "../feature/out"], scopes: ["app:run"] },
      { cwd: join(work, "app") },
    );
    expect(kit.contract.scopes).toEqual([
      "users:read",
      "users:write",
      "billing:manage",
      "app:run",
    ]);
    expect(kit.contract.roles).toEqual(["admin"]);
    expect(kit.issuers).toHaveLength(1);
  });

  it("builds from presets alone", async () => {
    const kit = await resolveKit(
      { presets: ["../base/out"] },
      { cwd: join(work, "app") },
    );
    expect(kit.contract.scopes).toEqual(["users:read", "users:write"]);
    expect(kit.resource).toBeUndefined();
  });

  it("fails when the project redefines a claim of a preset", async () => {
    const root = await project("clash", {
      "enum.json": { id_token: { plan: { values: ["free", "team"] } } },
      "type.json": { id_token: { seats: null } },
      "other.json": { ...GOOGLE, issuer: "https://other.example" },
    });
    await expect(
      resolveKit(
        { presets: ["../base/out"], claims: "./enum.json" },
        { cwd: root },
      ),
    ).rejects.toThrow(
      /the preset "\.\.\/base\/out" requests the claim plan as one of \["free","pro"\], and the project requests it as one of \["free","team"\]/,
    );
    await expect(
      resolveKit(
        { presets: ["../base/out"], claims: "./type.json" },
        { cwd: root },
      ),
    ).rejects.toThrow(/claim seats as number, and the project .* as string/);
    await expect(
      resolveKit(
        { presets: ["../base/out"], issuers: { google: "./other.json" } },
        { cwd: root },
      ),
    ).rejects.toThrow(InvalidPresetError);
  });
});

describe("merge", () => {
  it("keeps a claim optional only when every layer does", () => {
    const layer = (meta: Record<string, "string" | "string?">) => ({
      scopes: [],
      claims: { ...noClaims(), meta },
      describe: {},
      issuers: [],
    });
    expect(
      merge([
        { ...layer({ a: "string?", b: "string?" }), preset: "p" },
        layer({ a: "string", b: "string?" }),
      ]).claims.meta,
    ).toEqual({ a: "string", b: "string?" });
  });
});
