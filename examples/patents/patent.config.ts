import { defineConfig } from "@letters-patent/kit";

/**
 * The build of the Acme contract. The app is an OAuth 2.0 protected
 * resource: `resource.json` is its metadata (RFC 9728) and names its
 * scopes; the claims request names what the app requires of a user and its
 * `roles`, `groups`, and `entitlements` vocabularies; Google is the issuer,
 * from a vendored discovery document. The billing preset is the layer
 * under it: its `billing:manage` scope and its `plan` claim join the build
 * ahead of the ones here, and the `resource.json` the build writes lists
 * the scopes of both. The build writes to `.dist/`, and the package exports
 * the modules, so an app names this package as its preset.
 */
export default defineConfig({
  presets: ["@letters-patent/example-billing"],
  resource: "./src/resource.json",
  claims: "./src/claims.json",
  issuers: { google: "./src/issuers/google.json" },
  describe: {
    scopes: {
      "docs:read": "Read documents",
      "docs:write": "Create and edit documents",
    },
    roles: {
      admin: "Full control of the workspace",
      editor: "Edit documents",
      viewer: "Read documents",
    },
    groups: { engineering: "The engineering team", sales: "The sales team" },
    entitlements: {
      beta: "Early access to features in the works",
      export: "Export the workspace",
    },
    claims: {
      workspace: "The workspace slug",
    },
  },
  outDir: ".dist",
});
