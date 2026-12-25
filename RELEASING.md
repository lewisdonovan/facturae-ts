# Releasing `facturae-ts`

This repository is configured for automated releases using [`semantic-release`](https://semantic-release.gitbook.io/) and **npm Trusted Publishing (OIDC)** via GitHub Actions (`.github/workflows/release.yml`). No long-lived `NPM_TOKEN` secret is required once trusted publishing is configured.

## First-time setup (3 steps for Lewis)

1. **Publish the initial placeholder or v1 package on npm (or claim the package name)**
   Because npm Trusted Publishing is configured per-package on npmjs.com, create/claim `facturae-ts` on your npm account first (e.g., run `npm login` and `npm publish --access public` once locally from `main`, or create the package on npmjs.com if available).

2. **Configure Trusted Publishing on npmjs.com**
   In the `facturae-ts` package settings on [npmjs.com](https://www.npmjs.com/) under **Publishing access -> Trusted Publisher**, add GitHub Actions with:
   - **Organization / User**: `lewisdonovan`
   - **Repository**: `facturae-ts`
   - **Workflow filename**: `release.yml`
   - **Environment**: *(leave blank unless you add a GitHub Environment)*

3. **Enable and trigger automated releases**
   In GitHub **Settings -> Secrets and variables -> Actions -> Variables**, add a repository variable `AUTO_RELEASE` = `true` (so every conventional commit merged to `main` releases automatically), or run **Actions -> Release -> Run workflow** manually. `semantic-release` will compute the next SemVer version, publish to npm with provenance, and create the GitHub Release automatically.
