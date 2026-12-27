# Working on this repository

One game, played in two places. Keep it that way.

## The game is described once

- **A round lives in `src/lib/game/Table.svelte`** and the stage components beside
  it. Both clients render it.
- **`src/routes/room/[code]/+page.svelte`** is the website: a room code and a
  signed cookie.
- **`src/routes/discord/+page.svelte`** is the Discord activity: an activity
  instance and a Discord account.

Those two route files should contain **only how a player arrives** — auth, and
which room they land in. Anything about playing goes in `Table` or a stage
component, so both clients get it without anyone remembering to.

If you are about to edit either route file for a reason other than arrival,
stop: that is what divergence looks like from the inside. It has happened once
already — the activity lost the abandon-round control within an hour of the
shells being separate, and that is the game's only way out of a stuck round.

`test/one-game.test.ts` fails if a route reaches past `Table`.

## Copy

Everything a player reads is in `src/lib/i18n/en.ts`. Never hard-code a string
in a component. Adding a `Stage` or an `ErrorCode` to the protocol is a compile
error until every locale names it — that is deliberate, do not loosen it.

## Verifying

**Check the exit code. Do not grep the output.** `npm run check` chains
`svelte-check` and `tsc`; the two print differently, and grepping for `ERROR`
matches one and misses the other. This has shipped a broken build more than
once:

```
npm run check > /tmp/c.log 2>&1; echo $?
npm run lint  > /tmp/l.log 2>&1; echo $?
npm test      > /tmp/t.log 2>&1; echo $?
npm run build > /tmp/b.log 2>&1; echo $?
npx playwright test          # a real browser, at a phone viewport
```

All five before committing. CI runs the same and will not deploy without them.

**A new guard is not a guard until it has failed.** When adding a test or a type
constraint that is supposed to catch something, reintroduce the thing and watch
it go red, then put it back. A suite that cannot fail is decoration.

**Wait for a deploy to propagate** before concluding production is broken. A
request made immediately after `wrangler deploy` returns can still hit the
previous version.

## Secrets

`SESSION_SECRET` and `DISCORD_CLIENT_SECRET` are worker secrets and live in
`.dev.vars` locally. Never read one into the conversation, never commit one, and
never ask for one in chat — direct the user to `wrangler secret put`.

`PUBLIC_DISCORD_CLIENT_ID` and `CANONICAL_HOST` are vars in `wrangler.jsonc` and
are not secret.

## Deploying

Pushing to `main` deploys, once verification and the browser suite pass. Deploy
by hand only to check something; the pipeline is the normal route.

## Where the rest is

`README.md` is written as an encyclopedia article and covers the rules, the
architecture and the layout of the source. Read it before changing how a round
works.
