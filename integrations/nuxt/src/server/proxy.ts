import type { EventHandler } from "h3";

import { defineAuthProxy } from "@letters-patent/h3";

import { useRuntimeConfig } from "#imports";

/**
 * The auth routes of an app whose sign-in lives in another server: the
 * module mounts this under its prefix when its `origin` option is set, and
 * every action is passed on there. The origin is read per request off the
 * runtime config, so `NUXT_LETTERS_PATENT_ORIGIN` sets it per deployment.
 */
const proxy: EventHandler = defineAuthProxy(
  (event) => useRuntimeConfig(event).lettersPatent.origin,
);

export default proxy;
