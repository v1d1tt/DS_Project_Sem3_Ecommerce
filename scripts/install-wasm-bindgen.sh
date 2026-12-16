#!/usr/bin/env bash
# Installs the prebuilt wasm-bindgen CLI at the version pinned in
# engine-wasm/Cargo.toml into ./.tools/bin, after checking its SHA-256.
# Used by CI, the Vercel build and `npm run setup`.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(sed -n 's/^wasm-bindgen = "=\([0-9.]*\)"/\1/p' engine-wasm/Cargo.toml)
# Expected SHA-256 values are committed here, for the version pinned in
# engine-wasm/Cargo.toml. They were taken from the release assets and match the
# release's own .sha256sum files. When you bump wasm-bindgen, update both lines.
expected_version=0.2.130
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) target=x86_64-unknown-linux-musl; expected=9687f3bb551b9f66f37ed32a40d7913a00f7962db653054e56857bc306c3227f ;;
  Darwin-arm64) target=aarch64-apple-darwin; expected=b90ddb9357f584b1af897d58ad77e4cce2b48fc17e2a967bc249a87f72809444 ;;
  *) echo "no checked prebuilt wasm-bindgen for $(uname -sm); run: cargo install wasm-bindgen-cli --version $version --locked" >&2; exit 1 ;;
esac
if [ "$version" != "$expected_version" ]; then
  echo "engine-wasm/Cargo.toml pins wasm-bindgen $version but this script has checksums for $expected_version; update them" >&2; exit 1
fi
dest=.tools/bin
if [ -x "$dest/wasm-bindgen" ] && [ "$("$dest/wasm-bindgen" --version | cut -d' ' -f2)" = "$version" ]; then
  echo "wasm-bindgen $version already installed"; exit 0
fi
name="wasm-bindgen-$version-$target"
url="https://github.com/wasm-bindgen/wasm-bindgen/releases/download/$version/$name.tar.gz"
tmp=$(mktemp -d)
curl -fsSL "$url" -o "$tmp/w.tgz"
actual=$( (command -v sha256sum >/dev/null && sha256sum "$tmp/w.tgz" || shasum -a 256 "$tmp/w.tgz") | cut -d' ' -f1)
[ "$expected" = "$actual" ] || { echo "checksum mismatch for $name" >&2; exit 1; }
mkdir -p "$dest"
tar -xzf "$tmp/w.tgz" -C "$tmp"
cp "$tmp/$name/wasm-bindgen" "$dest/"
rm -rf "$tmp"
echo "wasm-bindgen $version installed in $dest"
