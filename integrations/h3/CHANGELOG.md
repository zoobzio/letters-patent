# @letters-patent/h3

## 0.0.6

### Patch Changes

- [`c9c716a`](https://github.com/zoobzio/letters-patent/commit/c9c716a9cccba07345e4eb9419843f7af9a63a3b) Thanks [@zoobzio](https://github.com/zoobzio)! - Sign-in for a standalone API. `@letters-patent/h3` is new: it holds
  `defineAuthHandlers`, which the Nuxt module re-exports as before, with
  `defineSession`, the user of a request, and `defineAuthProxy`, the auth
  routes of another server served as this one's own. The Nuxt module takes
  an `origin` (or `NUXT_LETTERS_PATENT_ORIGIN`) and then mounts the proxy
  under its prefix, so the app writes no route file.

  A bridge may answer `null` to refuse an account the vendor vouches for. The
  Google provider then fails the callback with a `refused` error and sets no
  session, and clears the session of an account refused since.

  `@letters-patent/google` exports `DEFAULT_COOKIE` and `securityScheme()`,
  the OpenAPI security scheme of the session cookie.

  The auth routes answer a continuation by the method of the request: a 302
  for a GET, the location as data for any other. They read `Sec-Fetch-Mode`
  and `Accept` no more, which a proxy between the browser and the server
  does not carry.

- Updated dependencies [[`c9c716a`](https://github.com/zoobzio/letters-patent/commit/c9c716a9cccba07345e4eb9419843f7af9a63a3b)]:
  - letters-patent@0.0.6
