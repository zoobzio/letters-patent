import type { Contract } from "@letters-patent/schema";
import type { Claim, Describe, Issuer, Layer } from "./types";

import { existsSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { defineSchema } from "@letters-patent/schema";
import { createJiti } from "jiti";
import { record } from "objectively";

import { InvalidPresetError } from "./error";
import { PROFILE_CLAIMS } from "./standard";
import { isText, isTextList } from "./util";

/** A preset as the build read it: its layer, and the modules it came from. */
export interface Preset {
  layer: Layer;

  /** The absolute path of each module of the preset the build read. */
  files: string[];
}

/** Whether a preset is named by a path rather than as a package. */
const local = (preset: string): boolean =>
  preset.startsWith(".") || isAbsolute(preset);

/**
 * Finds one module of a preset. A path, relative to the project root or
 * absolute, names the output directory of a kit build, and the module is a
 * file in it. Any other name is a package or a sub-path of one, and the
 * module resolves from the project root as an import of the project would:
 * `<preset>/config`, through the `exports` of the package.
 *
 * @throws InvalidPresetError when the module does not resolve.
 */
const locate = (preset: string, root: string, name: string): string => {
  if (local(preset)) {
    const path = join(resolve(root, preset), `${name}.mjs`);
    if (!existsSync(path)) {
      throw new InvalidPresetError(
        preset,
        `is not a kit build; there is no ${path} (run \`patent build\` there first)`,
      );
    }
    return path;
  }
  try {
    const resolved = createJiti(join(root, "package.json")).esmResolve(
      `${preset}/${name}`,
    );
    return resolved.startsWith("file:") ? fileURLToPath(resolved) : resolved;
  } catch (cause) {
    throw new InvalidPresetError(
      preset,
      `does not export "./${name}" to ${root}; a preset is a package that exports a kit build (run \`patent build\` in it, and list the module in its \`exports\`)`,
      { cause },
    );
  }
};

/** The descriptions the entries of a manifest list carry, by id. */
const described = (list: unknown): Record<string, string> | undefined => {
  const texts: Record<string, string> = {};
  for (const entry of Array.isArray(list) ? list : []) {
    if (record(entry) && isText(entry.id) && isText(entry.description)) {
      texts[entry.id] = entry.description;
    }
  }
  return Object.keys(texts).length > 0 ? texts : undefined;
};

/** Whether a value is an issuer as a build writes one. */
const isIssuer = (value: unknown): value is Issuer =>
  record(value) &&
  isText(value.id) &&
  isText(value.issuer) &&
  record(value.endpoints) &&
  isText(value.endpoints.authorize) &&
  isText(value.endpoints.token) &&
  record(value.caps) &&
  isTextList(value.scopes) &&
  isTextList(value.claims);

/**
 * Reads one preset: the modules of a kit build, as the layer they were
 * built from. The scopes, the vocabularies, and the meta fields are those
 * of its contract; the claims it requests and the descriptions are those
 * of its manifest; the issuers are its issuer modules. A preset built on
 * presets of its own carries them already: a build is flat.
 *
 * Its `resource.json`, when it has one, is not read: the resource a build
 * describes is its own, and only its scopes pass on.
 *
 * @param root - The project root.
 * @param preset - The preset, as the config names it.
 * @throws InvalidPresetError when the preset does not resolve to a kit
 *   build.
 */
export const readPreset = async (
  root: string,
  preset: string,
): Promise<Preset> => {
  const files: string[] = [];
  const load = async (name: string): Promise<Record<string, unknown>> => {
    const path = locate(preset, root, name);
    files.push(path);
    // The time of the last write is in the URL, so a preset built again in
    // the life of one process is read again and not from the module cache.
    const url = pathToFileURL(path);
    url.search = `?mtime=${statSync(path).mtimeMs}`;
    try {
      const module: unknown = await import(url.href);
      return record(module) ? module : {};
    } catch (cause) {
      throw new InvalidPresetError(preset, `has a ${name} that does not load`, {
        cause,
      });
    }
  };
  const malformed = (name: string): InvalidPresetError =>
    new InvalidPresetError(
      preset,
      `is not a kit build; its ${name} does not export what a build writes`,
    );

  const { contract: built } = await load("config");
  let contract: Contract;
  try {
    contract = defineSchema(built as Contract).base;
  } catch (cause) {
    throw new InvalidPresetError(
      preset,
      "is not a kit build; its config does not export a contract",
      { cause },
    );
  }

  const { manifest } = await load("manifest");
  if (!record(manifest) || !Array.isArray(manifest.claims)) {
    throw malformed("manifest");
  }
  const requested = manifest.claims.map((entry: unknown): Claim => {
    if (
      !record(entry) ||
      !isText(entry.id) ||
      typeof entry.essential !== "boolean" ||
      (entry.values !== undefined && !Array.isArray(entry.values))
    ) {
      throw malformed("manifest");
    }
    const claim: Claim = { name: entry.id, essential: entry.essential };
    if (entry.values !== undefined) {
      claim.values = entry.values as (string | number)[];
    }
    return claim;
  });
  const describe: Describe = {};
  for (const kind of [
    "scopes",
    "roles",
    "groups",
    "entitlements",
    "claims",
  ] as const) {
    const texts = described(manifest[kind]);
    if (texts !== undefined) {
      describe[kind] = texts;
    }
  }

  const { issuers: listed } = await load("issuers");
  if (!Array.isArray(listed)) {
    throw malformed("issuers");
  }
  const issuers: Issuer[] = [];
  for (const entry of listed as unknown[]) {
    if (!record(entry) || !isText(entry.id)) {
      throw malformed("issuers");
    }
    const { issuer } = await load(`issuers/${entry.id}`);
    if (!isIssuer(issuer) || issuer.id !== entry.id) {
      throw malformed(`issuers/${entry.id}`);
    }
    issuers.push(issuer);
  }

  return {
    files,
    layer: {
      preset,
      scopes: [...contract.scopes],
      claims: {
        requested,
        roles: [...contract.roles],
        groups: [...contract.groups],
        entitlements: [...contract.entitlements],
        profile: requested
          .map((claim) => claim.name)
          .filter((name) => PROFILE_CLAIMS.has(name)),
        meta: { ...contract.meta },
      },
      describe,
      issuers,
    },
  };
};

/**
 * Reads the presets of a config, in the order listed.
 *
 * @param root - The project root.
 * @param presets - The presets, as the config names them.
 */
export const readPresets = async (
  root: string,
  presets: readonly string[],
): Promise<Preset[]> => {
  const read: Preset[] = [];
  for (const preset of presets) {
    read.push(await readPreset(root, preset));
  }
  return read;
};
