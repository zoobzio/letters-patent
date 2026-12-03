# @letters-patent/h3

The server side of letters-patent for an [h3](https://h3.dev) app: the auth
routes over a provider, the user of a request, and a proxy for a front end
whose sign-in lives in another server. It is what a standalone API mounts,
and what [`@letters-patent/nuxt`](../nuxt) is built on.

## The auth routes

`defineAuthHandlers` turns a schema and a per-request provider constructor
into one handler that serves `session`, `login`, `callback`, `logout`, and
`refresh`. Mount it where the router names the action:

```ts
import { createApp, createRouter } from "h3";
import { defineSchema } from "letters-patent";
import { defineAuthHandlers } from "@letters-patent/h3";
import { createGoogleProvider } from "@letters-patent/google";
import { contract } from "./patent/config.mjs";

const schema = defineSchema(contract);
const provider = (event) =>
  createGoogleProvider(schema, { event, ...google }, bridge);

const router = createRouter();
router.use("/api/auth/:action", defineAuthHandlers(schema, provider));

const app = createApp().use(router);
```

A continuation a provider returns from `login` or `callback` becomes a 302
for a GET — a browser arriving by a link, or sent back by the auth host —
and data for any other method, which is how the browser transport asks.

## The user of a request

`defineSession` is the read half, for every other route: who a request is
from, resolved through the provider and proven against the contract, or
`null`.

```ts
import { defineSession } from "@letters-patent/h3";

const session = defineSession(schema, provider);

app.use(
  defineEventHandler(async (event) => {
    const user = await session(event);
    if (user === null) throw createError({ statusCode: 401 });
  }),
);
```

Each call resolves anew, so grants a bridge draws from the app's own
records are read as they are now. A bridge that refuses the account — it
answers `null` — leaves no user.

The answer is the contract's user, so it is whatever an API asks of a
caller. With [open-apiary](https://github.com/zoobzio/open-apiary), whose
router takes a `caller(event)`:

```ts
createApiaryRouter(apiary, {
  base: "/api",
  caller: async (event) => {
    const user = await session(event);
    return user === null
      ? undefined
      : { scopes: user.scopes ?? [], user: user.meta.user_id };
  },
});
```

What the caller needs beyond the standard claims — here the id of the
app's own record of the user — is a claim of the contract's `meta`, which
the bridge fills.

## A front end on another origin

A front end that does not host the sign-in mounts `defineAuthProxy` under
the same path. Each request is passed on to the server that does, and the
answer comes back as it was given: the status, the `Location` of a
redirect, every `Set-Cookie`.

```ts
import { defineAuthProxy } from "@letters-patent/h3";

router.use("/api/auth/:action", defineAuthProxy("https://api.example"));
```

The browser only ever sees the front end's origin, so the session cookie is
the front end's own and travels on every request to it, a server render
included. Two things follow:

- The server builds the provider's redirect URI for the origin the browser
  is on — the front end's — and the OAuth client lists that URI.
- A redirect is never followed by the proxy; the browser follows it, with
  the cookies it sets.

The origin may be a function of the request, for one read from the
environment at run time. The Nuxt module mounts this proxy for its `origin`
option.
