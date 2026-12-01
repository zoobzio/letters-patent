import type { Field, Keyword } from "@letters-patent/schema";
import type { Claim, Claims, Describe, Issuer, Layer } from "./types";

import { entries } from "objectively";

import { InvalidPresetError } from "./error";
import { VOCABULARY_CLAIMS } from "./standard";

/** The claims of a layer that requests none. */
export const noClaims = (): Claims => ({
  requested: [],
  roles: [],
  groups: [],
  entitlements: [],
  profile: [],
  meta: {},
});

/** A layer as an error names it. */
const named = (layer: Layer): string =>
  layer.preset === undefined ? "the project" : `the preset "${layer.preset}"`;

/** The members of each list, each once, in the order they first appear. */
const union = <T>(lists: readonly (readonly T[])[]): T[] => [
  ...new Set(lists.flat()),
];

/**
 * A meta field read apart: its literals or its keyword, and whether the
 * member may be absent.
 */
interface Shape {
  values?: readonly (string | number)[];
  word?: Keyword;
  optional: boolean;
}

const shape = (field: Field): Shape => {
  if (typeof field === "string") {
    return field.endsWith("?")
      ? { word: field.slice(0, -1) as Keyword, optional: true }
      : { word: field as Keyword, optional: false };
  }
  if (Array.isArray(field)) {
    return { values: field as readonly (string | number)[], optional: false };
  }
  const choice = field as {
    values: readonly (string | number)[];
    optional?: boolean;
  };
  return { values: choice.values, optional: choice.optional === true };
};

/** The field a shape declares: the reverse of {@link shape}. */
const field = ({ values, word, optional }: Shape): Field => {
  if (values !== undefined) {
    const literals = values as string[] | number[];
    return optional ? { values: literals, optional: true } : literals;
  }
  return optional ? `${word as Keyword}?` : (word as Keyword);
};

/** A field as an error shows it, without whether it is optional. */
const show = ({ values, word }: Shape): string =>
  values === undefined ? String(word) : `one of ${JSON.stringify(values)}`;

/**
 * Joins the meta fields of each layer, in the order they first appear. A
 * field two layers declare must be the same in both, but for whether it
 * may be absent: it is required when either layer requires it.
 *
 * @throws InvalidPresetError when two layers declare one claim two ways.
 */
const metaOf = (layers: readonly Layer[]): Record<string, Field> => {
  const seen = new Map<string, { shape: Shape; layer: Layer }>();
  for (const layer of layers) {
    for (const [name, declared] of entries(layer.claims.meta)) {
      const next = shape(declared);
      const earlier = seen.get(name);
      if (earlier === undefined) {
        seen.set(name, { shape: next, layer });
        continue;
      }
      if (
        earlier.shape.word !== next.word ||
        JSON.stringify(earlier.shape.values) !== JSON.stringify(next.values)
      ) {
        throw new InvalidPresetError(
          earlier.layer.preset ?? "",
          `requests the claim ${name} as ${show(earlier.shape)}, and ${named(layer)} requests it as ${show(next)}; a claim of a preset cannot be redefined`,
        );
      }
      earlier.shape = {
        ...earlier.shape,
        optional: earlier.shape.optional && next.optional,
      };
    }
  }
  return Object.fromEntries(
    [...seen].map(([name, found]) => [name, field(found.shape)]),
  );
};

/**
 * Joins the claims request of each layer. The vocabularies join, each
 * member once. A claim two layers request is one request, essential when
 * either is. The request of a vocabulary claim lists the whole vocabulary.
 *
 * @throws InvalidPresetError when two layers declare one claim two ways.
 */
const claimsOf = (layers: readonly Layer[]): Claims => {
  const claims: Claims = {
    requested: [],
    roles: union(layers.map((layer) => layer.claims.roles)),
    groups: union(layers.map((layer) => layer.claims.groups)),
    entitlements: union(layers.map((layer) => layer.claims.entitlements)),
    profile: union(layers.map((layer) => layer.claims.profile)),
    meta: metaOf(layers),
  };

  const requested = new Map<string, Claim>();
  for (const found of layers.flatMap((layer) => layer.claims.requested)) {
    const earlier = requested.get(found.name);
    const merged: Claim = {
      name: found.name,
      essential: found.essential || earlier?.essential === true,
    };
    const values = earlier?.values ?? found.values;
    if (values !== undefined) {
      merged.values = values;
    }
    requested.set(found.name, merged);
  }
  for (const name of VOCABULARY_CLAIMS) {
    const found = requested.get(name);
    if (found !== undefined && claims[name].length > 0) {
      found.values = claims[name];
    }
  }
  claims.requested = [...requested.values()];
  return claims;
};

/** Joins the descriptions of each layer: a later layer's replaces an earlier one's. */
const describeOf = (layers: readonly Layer[]): Describe => {
  const kinds = [
    "scopes",
    "roles",
    "groups",
    "entitlements",
    "claims",
  ] as const;
  const describe: Describe = {};
  for (const kind of kinds) {
    const texts = Object.assign(
      {},
      ...layers.map((layer) => layer.describe[kind] ?? {}),
    ) as Record<string, string>;
    if (Object.keys(texts).length > 0) {
      describe[kind] = texts;
    }
  }
  return describe;
};

/**
 * Joins the issuers of each layer, in the order their ids first appear. An
 * id two layers share is one issuer, as the later layer read it.
 *
 * @throws InvalidPresetError when two layers give one id to two issuers.
 */
const issuersOf = (layers: readonly Layer[]): Issuer[] => {
  const seen = new Map<string, { issuer: Issuer; layer: Layer }>();
  for (const layer of layers) {
    for (const issuer of layer.issuers) {
      const earlier = seen.get(issuer.id);
      if (earlier !== undefined && earlier.issuer.issuer !== issuer.issuer) {
        throw new InvalidPresetError(
          earlier.layer.preset ?? "",
          `names ${earlier.issuer.issuer} as the issuer ${issuer.id}, and ${named(layer)} names ${issuer.issuer}; an issuer id is one issuer in every layer`,
        );
      }
      seen.set(issuer.id, { issuer, layer });
    }
  }
  return [...seen.values()].map((found) => found.issuer);
};

/**
 * Merges the layers of a build into one. The layers are in the order they
 * apply: each preset as the config lists it, then the project. A layer
 * only adds: the scopes and the vocabularies join, each member once; the
 * claims join under their names; the descriptions of a later layer replace
 * those of an earlier one; the issuers join under their ids.
 *
 * @param layers - The layer of each preset, then of the project.
 * @throws InvalidPresetError when two layers disagree about a claim or an
 *   issuer they share.
 */
export const merge = (layers: readonly Layer[]): Omit<Layer, "preset"> => ({
  scopes: union(layers.map((layer) => layer.scopes)),
  claims: claimsOf(layers),
  describe: describeOf(layers),
  issuers: issuersOf(layers),
});
