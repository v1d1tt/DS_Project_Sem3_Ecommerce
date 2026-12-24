# 0010: The built engine is in git

Status: accepted, 2026-12-23

## Context

Most changes are to products and pages. Those changes need only Node. The host builds the site with no Rust toolchain.

## Options

- Build the engine on the host. It is slow and needs a Rust toolchain there.
- Publish the engine as an npm package. That is a second release to look after.
- Commit the built files.

## Decision

`npm run engine` writes `web/src/engine/pkg` and `types.ts`, and both are in git. The script fails when the engine is larger than 260 KB with gzip. Today it is 720 KB, or 219 KB with brotli.

`web/src/engine/pkg/made-from.txt` holds a SHA-256 of all Rust files, the `Cargo.toml` files and `rust-toolchain.toml`. CI fails when it does not match the code. `Cargo.lock` is left out on purpose, so that a new version of a test tool does not ask for a new engine build.

## Consequences

- Work on pages needs only Node.
- A change in Rust needs one more command, and a commit with a binary file. The git history grows with each one.
- An update in `Cargo.lock` alone reaches the store only at the next engine build.
- CI compares the fingerprint, not the bytes. It does not prove that the file in git came from that code. The unit tests and the browser tests run with the file in git.
