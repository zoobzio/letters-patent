# @letters-patent/kit

## 0.0.6

### Patch Changes

- Updated dependencies []:
  - @letters-patent/schema@0.0.6

## 0.0.5

### Patch Changes

- [`49c3cfa`](https://github.com/zoobzio/letters-patent/commit/49c3cfa99d967a7469c3d5d4a8ca8665ff54b313) Thanks [@zoobzio](https://github.com/zoobzio)! - Add `presets` to the kit config: kit builds a project extends. The scopes, the claims, the descriptions, and the issuers of each preset join the build ahead of the project's own, and the output is one build with one contract. A preset is a package that exports a kit build, a sub-path of one, or a path to an output directory. A layer only adds: a claim two layers request must be the same claim in both, and an issuer id two layers share must name the same issuer.

  Add `scopes` to the kit config, and make `resource` optional. A resource document (RFC 9728) describes one deployed resource, so a preset that is none names its scopes in the config, and its build writes no `resource.json`. A config with `resource` names its scopes in the document and cannot set `scopes`. The `resource.json` of a build with presets lists the scopes of every layer.

  `assemble` takes the scope list in place of the resource document, `verify` takes an optional resource, and `Kit.resource` is optional.

- Updated dependencies []:
  - @letters-patent/schema@0.0.5

## 0.0.4

### Patch Changes

- [`bc81342`](https://github.com/zoobzio/letters-patent/commit/bc8134232d7d29058901ce5bf28e9b896faf1bc4) Thanks [@zoobzio](https://github.com/zoobzio)! - Republish all packages after the failed 0.0.3 npm release.

- Updated dependencies [[`bc81342`](https://github.com/zoobzio/letters-patent/commit/bc8134232d7d29058901ce5bf28e9b896faf1bc4)]:
  - @letters-patent/schema@0.0.4

## 0.0.3

### Patch Changes

- [`3b9e823`](https://github.com/zoobzio/letters-patent/commit/3b9e823e34b81d298bea546b1d55ca21e04191a9) Thanks [@zoobzio](https://github.com/zoobzio)! - Republish all packages after the failed 0.0.2 npm release.

- Updated dependencies [[`3b9e823`](https://github.com/zoobzio/letters-patent/commit/3b9e823e34b81d298bea546b1d55ca21e04191a9)]:
  - @letters-patent/schema@0.0.3

## 0.0.2

### Patch Changes

- [`39e11fd`](https://github.com/zoobzio/letters-patent/commit/39e11fdfa3a7eb8fa86ffdbbcfeb510364362662) Thanks [@zoobzio](https://github.com/zoobzio)! - Build the contract from the standards, and shape the user after them.

  - `@letters-patent/kit` (new): `patent build` reads an app's OAuth 2.0
    Protected Resource Metadata (RFC 9728), an OpenID Connect claims request
    (Core §5.5), and each issuer's discovery document (RFC 8414), assembles and
    proves the contract, and writes the
    typed modules the runtime consumes: the vocabulary unions and guards, the
    contract and its `Contract` type, a manifest, one module per issuer with
    its endpoints, capabilities, and `Claims` type, and `resource.json` ready
    to serve at `/.well-known/oauth-protected-resource`. It warns about what
    the documents cannot settle — a claim the issuer does not publish, an
    issuer without PKCE or refresh — and fails on a malformed document.
  - `@letters-patent/schema`: the contract declares four vocabularies —
    `scopes`, `roles`, `groups`, `entitlements` — the authorization claims of
    RFC 9068 §2.2.3.1. `User` takes the registered claim names: `sub`,
    `email_verified`, `preferred_username`, `picture`, `iat`, `exp` (epoch
    seconds) replace `id`, `verified`, `username`, `avatar`, `issued`,
    `expires`; `status` is gone; the four grant lists are optional and read
    as none when absent. A meta field may be multi-valued (`"string[]"`,
    `"number[]"`), a numeric enum, or a choice (`{ values, optional }`).
  - `@letters-patent/core`: `in(...groups)` and `has(...entitlements)` join
    `can` and `is`; `denied` reports `group` and `entitlement` checks; `stale`
    reads `exp` in seconds.
  - `@letters-patent/nuxt`: the module builds the contract from
    `patent.config.ts` with the kit, forwards a `preset` package's kit build,
    or takes a contract inline, and writes the same modules the CLI writes
    under `#build/letters-patent/`; the `auth` page-meta accepts `groups` and
    `entitlements`.
  - `@letters-patent/google`: the provider sets `iat` and `exp` in seconds.

- Updated dependencies [[`39e11fd`](https://github.com/zoobzio/letters-patent/commit/39e11fdfa3a7eb8fa86ffdbbcfeb510364362662)]:
  - @letters-patent/schema@0.0.2
