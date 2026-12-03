import type { Contract, Meta, Schema, User } from "letters-patent";
import type { Provider } from "letters-patent/sdk";
import type { H3Event } from "h3";

import { defineState } from "letters-patent/sdk";

/**
 * Turn a schema and a per-request provider constructor into the question a
 * server asks of every request: who is this from. The answer is the user
 * of the request's session, resolved through the provider and proven
 * against the contract, or `null` for a request with none.
 *
 * It is the read half of {@link defineAuthHandlers}, for the routes that
 * are not the auth routes: a middleware that guards an API, or the caller
 * of a request to one.
 *
 * ```ts
 * const session = defineSession(schema, (event) => provider(event));
 *
 * const user = await session(event);
 * if (user === null) throw createError({ statusCode: 401 });
 * ```
 *
 * Each call resolves anew — a provider that draws grants from the app's
 * own records reads them as they are now.
 */
export const defineSession = <C extends Contract>(
  schema: Schema<C>,
  provider: (event: H3Event) => Provider<C>,
): ((event: H3Event) => Promise<User<Meta<C>> | null>) => {
  return async (event) => {
    const state = defineState(schema);
    await provider(event).resolve(state, schema);
    return state.current;
  };
};
