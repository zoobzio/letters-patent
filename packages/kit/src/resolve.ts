import type { GenerateOptions, Issuer, Kit, KitConfig, Source } from "./types";

import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { entries } from "objectively";

import { assemble } from "./assemble";
import { parseClaims } from "./claims";
import { OUT_DIR } from "./constant";
import { describe } from "./describe";
import { parseDiscovery } from "./discovery";
import { InvalidDocumentError } from "./error";
import { validate } from "./load";
import { merge, noClaims } from "./merge";
import { readPresets } from "./preset";
import { parseResource } from "./resource";
import { loader, locate, locateIssuer, normalize } from "./source";
import { verify } from "./verify";

/**
 * Validates a config and resolves it into a {@link Kit}. This is the only
 * step that reads: the presets, the resource document, the claims request,
 * and each issuer's discovery document. It merges the presets and the
 * project into one layer, assembles and proves the contract, describes it,
 * and verifies the documents against each other. {@link generate} turns
 * the result into files.
 *
 * @param config - The kit config.
 * @param options - The project root and I/O hooks.
 * @throws InvalidConfigError when the config breaks a rule, before any read.
 * @throws InvalidPresetError when a preset cannot join the build.
 * @throws InvalidDocumentError when a document is not what its standard says.
 */
export const resolveKit = async (
  config: KitConfig,
  options: GenerateOptions = {},
): Promise<Kit> => {
  validate(config);
  const root = resolve(options.cwd ?? process.cwd());
  const { base, load, documents } = loader(root, options.req);

  /** Names a document for error messages: project-relative when local. */
  const name = (url: URL): string =>
    url.protocol === "file:" ? relative(root, fileURLToPath(url)) : url.href;

  /** Reads and parses one JSON document. */
  const read = async (url: URL): Promise<{ doc: unknown; origin: string }> => {
    const origin = name(url);
    const text = await load(url);
    try {
      return { doc: JSON.parse(text) as unknown, origin };
    } catch {
      throw new InvalidDocumentError(origin, "is not valid JSON");
    }
  };

  const at = (source: Source): URL => locate(source, base);

  const presets = await readPresets(root, config.presets ?? []);

  let resource;
  if (config.resource !== undefined) {
    const resourceDoc = await read(at(config.resource));
    resource = parseResource(resourceDoc.doc, resourceDoc.origin);
  }

  let claims;
  if (config.claims !== undefined) {
    const claimsDoc = await read(at(config.claims));
    claims = parseClaims(claimsDoc.doc, claimsDoc.origin, config.types);
  }

  const issuers: Issuer[] = [];
  for (const [id, source] of entries(config.issuers ?? {})) {
    const issuerDoc = await read(locateIssuer(source, base));
    issuers.push(parseDiscovery(issuerDoc.doc, id, issuerDoc.origin));
  }

  const merged = merge([
    ...presets.map((preset) => preset.layer),
    {
      scopes: resource?.scopes_supported ?? config.scopes ?? [],
      claims: claims ?? noClaims(),
      describe: config.describe ?? {},
      issuers,
    },
  ]);

  const { contract } = assemble(
    merged.scopes,
    merged.claims,
    resource?.resource,
  );
  const manifest = describe(contract, merged.claims, merged.describe);
  // The resource supports the scopes of every layer, so its metadata lists
  // them all.
  const served =
    resource === undefined
      ? undefined
      : { ...resource, scopes_supported: [...contract.scopes] };
  const warnings = verify(served, merged.claims, merged.issuers);

  return {
    contract,
    ...(served === undefined ? {} : { resource: served }),
    issuers: merged.issuers,
    manifest,
    claims: merged.claims,
    outDir: normalize(config.outDir ?? OUT_DIR),
    documents: [...presets.flatMap((preset) => preset.files), ...documents],
    warnings,
  };
};
