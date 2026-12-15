#!/usr/bin/env bash
# Vercel build image has no Rust. Install rustup (the toolchain itself comes
# from rust-toolchain.toml), the pinned wasm-bindgen, and the npm packages.
set -euo pipefail
if ! command -v cargo >/dev/null; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain none
fi
bash scripts/install-wasm-bindgen.sh
npm ci
