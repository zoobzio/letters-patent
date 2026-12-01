# @letters-patent/example-patents

The Acme contract as a package: the standard documents under `src/`,
a `patent.config.ts` that points at them, and the kit build under `.dist/`.
The package exports the built modules — `./config`, `./manifest`,
`./issuers`, `./issuers/google`, `./resource.json` — so an app names it as
its preset:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ["@letters-patent/nuxt"],
  lettersPatent: { preset: "@letters-patent/example-patents" },
});
```

| Document                  | Standard                      | Gives                                              |
| ------------------------- | ----------------------------- | -------------------------------------------------- |
| `src/resource.json`       | RFC 9728                      | `docs:read`, `docs:write`                          |
| `src/claims.json`         | OIDC Core §5.5 claims request | roles, groups, entitlements, `workspace`, `locale` |
| `src/issuers/google.json` | OIDC Discovery, vendored      | Google's endpoints and capabilities                |

The `billing:manage` scope and the `plan` claim are not in these documents:
they come from the [billing preset](../billing), which the config lists
under `presets`. The build puts them ahead of the package's own, and the
`resource.json` it writes lists the scopes of both.

```sh
pnpm build   # patent build → .dist/
pnpm test    # exercises the built modules and their types
```

The build warns that Google publishes none of `roles`, `groups`,
`entitlements`, `plan`, or `workspace`. The [Nuxt example](../nuxt) supplies
them from the app's own records in its bridge.
