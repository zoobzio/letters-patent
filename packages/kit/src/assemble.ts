import type { Contract, Schema } from "@letters-patent/schema";
import type { Claims } from "./types";

import { SchemaError, defineSchema } from "@letters-patent/schema";

import { InvalidDocumentError } from "./error";

/** One line for a schema issue: the dotted path, then the message. */
const line = (issue: { path?: (string | number)[]; message: string }) =>
  `${(issue.path ?? []).join(".")}: ${issue.message}`;

/**
 * Assembles the contract from the scopes and the claims request, and
 * proves it: `defineSchema` validates the contract against its own
 * `contract` kind, so a vocabulary the documents got past the parsers —
 * an empty name, a repeat across sections — fails here with the path.
 *
 * @param scopes - The scope vocabulary: the `scopes_supported` of the resource document, or the scopes of the config, with those of the presets.
 * @param claims - The claims request read apart; or none, for empty vocabularies and no meta.
 * @param origin - What names the build in an error: the resource it describes.
 * @returns The contract and its schema.
 */
export const assemble = (
  scopes: readonly string[],
  claims?: Claims,
  origin = "the contract",
): { contract: Contract; schema: Schema<Contract> } => {
  const contract: Contract = {
    scopes,
    roles: claims?.roles ?? [],
    groups: claims?.groups ?? [],
    entitlements: claims?.entitlements ?? [],
    meta: claims?.meta ?? {},
  };
  try {
    const schema = defineSchema(contract);
    return { contract: schema.parse.contract(contract), schema };
  } catch (error) {
    if (!(error instanceof SchemaError)) {
      throw error;
    }
    throw new InvalidDocumentError(
      origin,
      `the assembled contract violates the schema —\n${error.issues.map(line).join("\n")}`,
    );
  }
};
