import { defineConfig } from "@letters-patent/kit";

/**
 * The billing feature, as a preset: the scope its endpoints check and the
 * claim its screens read, for every app that takes the feature in. It is
 * no resource of its own, so it has no resource document: the scope is
 * named here, and the app that extends the preset lists it in its own
 * `resource.json`.
 */
export default defineConfig({
  scopes: ["billing:manage"],
  claims: "./src/claims.json",
  describe: {
    scopes: { "billing:manage": "Change the plan and payment method" },
    claims: { plan: "The billing plan the workspace is on" },
  },
  outDir: ".dist",
});
