# @letters-patent/example-billing

A preset: the part of a contract a shared feature brings. The billing
feature checks one scope and reads one claim, and names both here, so every
app that takes the feature in gets them without writing them again.

A preset is no protected resource, so it has no `resource.json`. Its scopes
are in the config:

```ts
// patent.config.ts
export default defineConfig({
  scopes: ["billing:manage"],
  claims: "./src/claims.json",
  describe: {
    scopes: { "billing:manage": "Change the plan and payment method" },
    claims: { plan: "The billing plan the workspace is on" },
  },
  outDir: ".dist",
});
```

The [patents example](../patents) extends it:

```ts
export default defineConfig({
  presets: ["@letters-patent/example-billing"],
  resource: "./src/resource.json",
  // …
});
```

```sh
pnpm build   # patent build → .dist/
```
