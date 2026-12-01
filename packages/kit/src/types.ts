import type { Contract, Field, Keyword } from "@letters-patent/schema";

/**
 * Where a document lives: a path relative to the project root, or an
 * absolute `file:` or `https:` URL.
 */
export type Source = string | URL;

/**
 * Descriptions for the manifest, keyed by member id.
 */
export interface Describe {
  scopes?: Record<string, string>;
  roles?: Record<string, string>;
  groups?: Record<string, string>;
  entitlements?: Record<string, string>;
  claims?: Record<string, string>;
}

/**
 * The authored `patent.config.ts`: which standard documents the contract is
 * built from, the presets it extends, and where the build writes.
 */
export interface KitConfig {
  /**
   * The app's OAuth 2.0 Protected Resource Metadata (RFC 9728). Its
   * `scopes_supported` is the scope vocabulary; its `authorization_servers`
   * name the issuers the app trusts. The build re-emits the document as
   * `resource.json`, with the scopes of the presets beside its own, ready
   * to serve at `/.well-known/oauth-protected-resource`.
   *
   * The document describes one deployed resource, so only an app has one.
   * A package that is no resource of its own — a preset that apps extend —
   * leaves it out and names its scopes under `scopes`; its build writes no
   * `resource.json`.
   */
  resource?: Source;

  /**
   * The scope vocabulary of a build with no resource document: a preset's
   * own scopes. A config with `resource` names its scopes in the document,
   * and cannot set this.
   */
  scopes?: string[];

  /**
   * The presets the build extends: kit builds whose scopes, claims,
   * descriptions, and issuers join the build ahead of the project's own.
   * Each is a package that exports a kit build (`./config`, `./manifest`,
   * `./issuers`, `./issuers/<id>`), a sub-path of a package that holds one
   * (`@acme/framework/patents`), or a path to the output directory of one.
   * The presets apply in the order listed, then the project.
   *
   * A preset only adds. The vocabularies join, each member once. A claim
   * two layers request must be the same claim in both — the same literals,
   * the same type — and is essential when either says so. A description of
   * a later layer replaces an earlier one. An issuer id two layers share
   * must name the same issuer. Defaults to none.
   */
  presets?: string[];

  /**
   * An OpenID Connect claims request (OIDC Core §5.5): the claims the app
   * requires of a user, under `id_token` or `userinfo`. `roles`, `groups`,
   * and `entitlements` with `values` become the vocabularies (RFC 9068
   * §2.2.3.1); every other claim becomes a meta field — `values` an enum,
   * `essential` whether the member is required. The profile claims a user
   * carries directly (`email`, `name`, `picture`, …) are recorded for
   * verification against the issuers. Without a document, the vocabularies
   * beyond scopes are empty and meta has no members.
   */
  claims?: Source;

  /**
   * The issuers, by id: each a discovery document (OpenID Connect
   * Discovery / RFC 8414), or an issuer identifier the build fetches
   * `/.well-known/openid-configuration` from. The build emits one module
   * per issuer with its endpoints and capabilities, and warns when a
   * requested claim or scope is outside what the issuer publishes.
   */
  issuers?: Record<string, Source>;

  /**
   * Descriptions for the manifest, by member id. The standards carry none:
   * RFC 9728 lists scopes with no text, and a claims request names claims
   * with no text.
   */
  describe?: Describe;

  /**
   * The type of a custom claim that declares no `values`. A claims request
   * carries no types; a claim absent here, and outside the OpenID Connect
   * standard claims, is a string.
   */
  types?: Record<string, Keyword>;

  /**
   * The output directory, relative to the project root. Defaults to
   * `patent`.
   */
  outDir?: string;
}

/**
 * The app's Protected Resource Metadata as read: the required members
 * normalized, every other member passed through to `resource.json`.
 */
export interface Resource {
  resource: string;
  authorization_servers: string[];
  scopes_supported: string[];
  [key: string]: unknown;
}

/**
 * One requested claim, as the claims request declares it.
 */
export interface Claim {
  name: string;
  essential: boolean;
  values?: (string | number)[];
}

/**
 * The claims request read apart: the vocabularies, the profile claims a
 * user carries directly, and the meta fields the rest lower to.
 */
export interface Claims {
  /** Every claim in the document, in authored order. */
  requested: Claim[];

  roles: string[];
  groups: string[];
  entitlements: string[];

  /** Requested claims that are members of `User`: `email`, `name`, … */
  profile: string[];

  /** The meta construction the other claims lower to. */
  meta: Record<string, Field>;
}

/**
 * An issuer's endpoints, as its discovery document names them. `authorize`
 * and `token` are always present; the rest when the issuer publishes them.
 */
export interface Endpoints {
  authorize: string;
  token: string;
  jwks?: string;
  userinfo?: string;
  revoke?: string;
  endSession?: string;
  introspect?: string;
}

/**
 * What an issuer can do for a provider, read off its discovery document.
 */
export interface Caps {
  /** The authorization code grant is supported. */
  code: boolean;
  /** PKCE with `S256` is supported. */
  pkce: boolean;
  /** The refresh token grant is supported — a provider can implement `refresh` against it. */
  refresh: boolean;
  /** A revocation endpoint (RFC 7009) is published — `logout` can revoke. */
  revoke: boolean;
  /** An end-session endpoint (RP-Initiated Logout) is published. */
  endSession: boolean;
  /** A userinfo endpoint is published. */
  userinfo: boolean;
}

/**
 * One issuer, read from its discovery document.
 */
export interface Issuer {
  id: string;
  issuer: string;
  endpoints: Endpoints;
  caps: Caps;
  /** `scopes_supported`: the issuer's own scopes, such as `openid email profile`. */
  scopes: string[];
  /** `claims_supported`: the claims the issuer can issue. */
  claims: string[];
}

/** An interface entry for a vocabulary member. */
export interface Entry {
  id: string;
  name: string;
  description?: string;
}

/** An interface entry for a requested claim. */
export interface ClaimEntry extends Entry {
  essential: boolean;
  values?: (string | number)[];
}

/**
 * The vocabularies and claims of a build as an interface presents them: a
 * consent screen, an admin console.
 */
export interface Manifest {
  scopes: Entry[];
  roles: Entry[];
  groups: Entry[];
  entitlements: Entry[];
  claims: ClaimEntry[];
}

/**
 * One layer of a build: what a preset, or the project itself, brings.
 * {@link merge} joins the layers into the one the contract is assembled
 * from.
 */
export interface Layer {
  /** The preset the layer came from, as the config names it. The project's own layer has none. */
  preset?: string;

  /** The layer's scopes. */
  scopes: string[];

  /** The layer's claims request, read apart. */
  claims: Claims;

  /** The layer's descriptions. */
  describe: Describe;

  /** The layer's issuers. */
  issuers: Issuer[];
}

/**
 * The validated core of a build: what the emitters read. A consumer that
 * holds only a contract — a framework module given one inline — omits the
 * rest; the emitters then derive a manifest with titled ids and write no
 * issuer or resource files.
 */
export interface Core {
  /** The contract, proven. */
  contract: Contract;

  /** The Protected Resource Metadata the scopes came from. */
  resource?: Resource;

  /** The issuers, in config order. */
  issuers?: Issuer[];

  /** The manifest. Derived from the contract when omitted. */
  manifest?: Manifest;
}

/**
 * A resolved config: the {@link Core} with its issuers and manifest
 * present, the output directory, the local documents the build read, and
 * the warnings the verification raised. `resource` is present when the
 * config names a resource document, with the scopes of every layer.
 */
export interface Kit extends Core {
  issuers: Issuer[];
  manifest: Manifest;

  /** The claims of every layer, merged. */
  claims: Claims;

  /** The output directory, normalized and relative to the project root. */
  outDir: string;

  /**
   * The absolute path of each local document the build read, and of each
   * module of a preset. A dev server watches these paths to rebuild on
   * change.
   */
  documents: string[];

  /** What verification found short of an error. */
  warnings: string[];
}

/** One emitted file. `path` is relative to the output directory. */
export interface OutputFile {
  path: string;
  contents: string;
}

/** What {@link generate} returns. */
export interface Output {
  outDir: string;
  files: OutputFile[];
  warnings: string[];
}

/**
 * The document loader every read goes through. Receives a document URL and
 * returns its text.
 */
export type Req = (src: URL) => Promise<string>;

/** The I/O hooks of a build. */
export interface GenerateOptions {
  /** The project root relative sources resolve against. Defaults to `process.cwd()`. */
  cwd?: string;

  /**
   * The loader for every document the build reads. Defaults to the
   * filesystem for `file:` URLs and to `fetch` for all other URLs.
   */
  req?: Req;
}

/** Options for {@link build}: the project location and the I/O hooks. */
export type BuildOptions = Omit<GenerateOptions, "cwd"> & {
  /** The project root. Defaults to `process.cwd()`. */
  root?: string;

  /** The config file, relative to `root`. Defaults to `patent.config.ts`. */
  config?: string;
};
