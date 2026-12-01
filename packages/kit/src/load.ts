import type { KitConfig } from "./types";

import { existsSync } from "node:fs";

import { keyword } from "@letters-patent/schema";
import { createJiti } from "jiti";
import { entries, record } from "objectively";

import {
  InvalidConfigError,
  MalformedConfigError,
  MissingConfigError,
} from "./error";
import { inside, normalize } from "./source";
import { isText, repeated } from "./util";

/** Whether a value is a source designator: a string or a URL. */
const isSource = (value: unknown): value is string | URL =>
  (typeof value === "string" && value !== "") || value instanceof URL;

/** Whether a value is a plain record. {@link validate} checks its members. */
const isConfig = (value: unknown): value is KitConfig => record(value);

/** Whether a value is a scope: one non-empty token (RFC 6749 §3.3). */
const isScope = (value: unknown): value is string =>
  typeof value === "string" && value !== "" && !/\s/.test(value);

/**
 * Checks a config against its rules before any document is read: every
 * source is a string or URL, the scopes are a list of tokens and stand in
 * for a resource document only, the presets are a list of names, every
 * issuer id is a usable file name, every `types` entry is a bare keyword,
 * and `outDir` stays inside the project.
 *
 * @throws InvalidConfigError when a rule is broken.
 */
export const validate = (config: KitConfig): void => {
  if (config.resource !== undefined && !isSource(config.resource)) {
    throw new InvalidConfigError("resource", "resource must be a path or URL");
  }
  if (config.scopes !== undefined) {
    if (config.resource !== undefined) {
      throw new InvalidConfigError(
        "scopes",
        "scopes cannot be set beside resource; a resource document names its scopes under scopes_supported",
      );
    }
    if (!Array.isArray(config.scopes) || !config.scopes.every(isScope)) {
      throw new InvalidConfigError(
        "scopes",
        "scopes must be a list of scope names, each a single non-empty token",
      );
    }
    const twice = repeated(config.scopes);
    if (twice.length > 0) {
      throw new InvalidConfigError(
        "scopes",
        `scopes repeats ${twice.join(", ")}`,
      );
    }
  }
  if (
    config.presets !== undefined &&
    (!Array.isArray(config.presets) ||
      !config.presets.every((preset) => isText(preset)))
  ) {
    throw new InvalidConfigError(
      "presets",
      "presets must be a list of kit builds, each a package or a path",
    );
  }
  if (config.claims !== undefined && !isSource(config.claims)) {
    throw new InvalidConfigError("claims", "claims must be a path or URL");
  }
  if (config.issuers !== undefined) {
    if (!record(config.issuers)) {
      throw new InvalidConfigError(
        "issuers",
        "issuers must map an id to a discovery document or issuer URL",
      );
    }
    for (const [id, source] of entries(config.issuers)) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
        throw new InvalidConfigError(
          "issuers",
          `issuer id ${JSON.stringify(id)} must be lowercase letters, digits, and hyphens`,
        );
      }
      if (!isSource(source)) {
        throw new InvalidConfigError(
          "issuers",
          `issuer ${id} must be a path or URL`,
        );
      }
    }
  }
  if (config.types !== undefined) {
    if (!record(config.types)) {
      throw new InvalidConfigError(
        "types",
        "types must map a claim to a keyword",
      );
    }
    for (const [claim, word] of entries(config.types)) {
      if (typeof word !== "string" || keyword(word) !== word) {
        throw new InvalidConfigError(
          "types",
          `types.${claim} must be a bare keyword (string, number, boolean, string[], number[])`,
        );
      }
    }
  }
  if (config.describe !== undefined && !record(config.describe)) {
    throw new InvalidConfigError("describe", "describe must be an object");
  }
  if (config.outDir !== undefined) {
    if (
      typeof config.outDir !== "string" ||
      !inside(normalize(config.outDir))
    ) {
      throw new InvalidConfigError(
        "outDir",
        "outDir must be a relative path inside the project",
      );
    }
  }
};

/**
 * Loads a config file through jiti and returns its default export. The file
 * can be TypeScript or JavaScript. The outer shape is checked here;
 * {@link resolveKit} validates the rest.
 *
 * @param path - The absolute path to the config file.
 * @throws MissingConfigError when no file exists at `path`.
 * @throws MalformedConfigError when the default export is not a config.
 */
export const loadConfig = async (path: string): Promise<KitConfig> => {
  if (!existsSync(path)) {
    throw new MissingConfigError(path);
  }
  const jiti = createJiti(import.meta.url, { moduleCache: false });
  const config = await jiti.import<unknown>(path, { default: true });
  if (!isConfig(config)) {
    throw new MalformedConfigError(path);
  }
  return config;
};
