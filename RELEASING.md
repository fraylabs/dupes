# Releasing

`npm run release:prepare` bundles an allowlisted runtime source tree and produces the standalone `@dupes/cli` tarball plus a SHA-256/source-commit manifest in ignored `release/`. The launcher is Apache-2.0; bundled apps remain AGPL-3.0-only. The npm package includes its runtime and dependencies so it doesn't need the monorepo or a GitHub download at startup. Generated runtime Docker builds select the app's Node entry point; persistent data lives outside the npx cache.

## From GitHub Actions

`Release CLI` (`.github/workflows/release-cli.yml`) builds the tarball, installs it in an empty folder, starts both apps, and then publishes that same file with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/). There is no npm token. `Package CLI` runs the same build and checks on every push and can't publish.

1. Raise the version in `packages/cli/package.json` and push it to `main`.
2. Run `Release CLI` on `main` with the full commit SHA at its tip and the version. Leave `publish` off to only build and test.
3. Run it again with `publish` on. It stops if `main` has moved, the version differs, or the file isn't the one that was tested. The last job waits for the public tarball, compares it byte for byte and runs it with a clean `npx`.

If `confirm` fails, look at the version on npm before publishing again: the publish itself may have worked.

One-time setup, at the first release: on GitHub, make an environment named `npm` that only `main` can use. In the package's npm settings add a GitHub Actions trusted publisher with owner `fraylabs`, repository `dupes`, workflow `release-cli.yml`, environment `npm` and `npm publish` allowed. npm drops the setting if nothing is published within 2 days, so add it on release day.

## From your own machine

With the GitHub repository and npm scope already configured, publishing the prepared clean commit is one command:

```sh
DUPES_PUBLIC_GIT_REMOTE=git@github.com:OWNER/dupes.git npm run release:publish -- --confirm
```

The helper verifies the archive hash and clean source commit (and, if `DUPES_PUBLISH_GH_LOGIN` is set, the GitHub login), then pushes through SSH and publishes the prepared npm archive. `npm run release:check` does the archive checks alone and writes nothing. If either write fails, reconcile the GitHub/npm state before retrying. It never creates accounts or repositories.

Private data, environments, proof artifacts, generated runtime and release tarballs are ignored by Git.
