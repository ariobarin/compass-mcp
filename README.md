# Compass MCP

Read-only MCP access to the current [Compass](https://github.com/ariobarin/Compass) skills for regular ChatGPT chat mode.

Website: `https://compass.ariobarin.com/`

MCP endpoint: `https://compass.ariobarin.com/mcp`

## Freshness model

The server does not bundle Compass content. For each MCP request it resolves `ariobarin/compass` `main` to one Git commit, then reads `sources.json` and every public skill from that exact revision. The public skills are the names under `skills` and `own`. The names under `helpers` are left off the list, but can still be read.

If `sources.json` does not exist at that commit, the server reads the older Codex layout instead. That path lives in `src/codex-layout.ts`, which says what to delete once Compass `main` has the new layout.

Normal requests cache the branch head for at most 15 seconds. Immutable revision catalogs are reused inside a Worker isolate. `GET /healthz?fresh=1` bypasses the branch-head cache and returns `source_revision`, so CI can compare production with a known Compass commit.

A single request never mixes files from different Compass revisions.

The homepage is rendered by the same Worker from the same revision-pinned catalog. It shows the live source revision and skill list without maintaining a second copy of Compass content.

## Tools

- `list_skills` returns the public skills and the revision. `only_when_asked` marks skills that should not start on their own.
- `get_skill` returns one `SKILL.md` by name, helpers included.
- `search` finds listed skills. `fetch` returns a search result by id, or a file that a skill names by its repository path, such as `skills/how/SKILL.md`. Only paths inside `skills/`, `docs/harness/`, and `agents/` can be read.
- `get_profile` says that there is no user profile, because Compass no longer has one. It stays so that existing ChatGPT connections keep working.

## Local checks

Use Node.js 22 or later.

```bash
npm install
npm run build
npm test
npm run smoke:worker
```

To run the Worker smoke test against a local Compass folder instead of GitHub, set `COMPASS_DIR`:

```bash
COMPASS_DIR=../Compass npm run smoke:worker
```

Run the local HTTP server with `npm run dev`. It listens on `127.0.0.1:3000` unless `HOST` or `PORT` is set.

## Production verification

```bash
npm run smoke:remote
npm run verify:remote
```

`verify:remote` fails when the production Worker reports a Compass revision different from current `main`. Set `EXPECTED_COMPASS_REVISION` to compare against a specific commit, such as a GitHub Actions `GITHUB_SHA`.

## Deploy

Authenticate Wrangler with the Cloudflare account that owns `ariobarin.com`, then run:

```bash
npm run deploy
npm run smoke:remote
npm run verify:remote
```

Deployments change server code only. Compass content changes do not require a Worker deployment.
