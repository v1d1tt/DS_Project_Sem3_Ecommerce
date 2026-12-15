#!/usr/bin/env bash
# Installs the prebuilt wasm-bindgen CLI at the version pinned in
# engine-wasm/Cargo.toml into ./.tools/bin, after checking its SHA-256.
# Used by CI, the Vercel build and `npm run setup`.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(sed -n 's/^wasm-bindgen = "=\([0-9.]*\)"/\1/p' engine-wasm/Cargo.toml)
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) target=x86_64-unknown-linux-musl ;;
  Linux-aarch64) target=aarch64-unknown-linux-gnu ;;
  Darwin-arm64) target=aarch64-apple-darwin ;;
  Darwin-x86_64) target=x86_64-apple-darwin ;;
  *) echo "no prebuilt wasm-bindgen for $(uname -sm); run: cargo install wasm-bindgen-cli --version $version --locked" >&2; exit 1 ;;
esac
dest=.tools/bin
if [ -x "$dest/wasm-bindgen" ] && [ "$("$dest/wasm-bindgen" --version | cut -d' ' -f2)" = "$version" ]; then
  echo "wasm-bindgen $version already installed"; exit 0
fi
name="wasm-bindgen-$version-$target"
url="https://github.com/wasm-bindgen/wasm-bindgen/releases/download/$version/$name.tar.gz"
tmp=$(mktemp -d)
curl -fsSL "$url" -o "$tmp/w.tgz"
curl -fsSL "$url.sha256sum" -o "$tmp/w.sha"
expected=$(cut -d' ' -f1 < "$tmp/w.sha")
actual=$( (command -v sha256sum >/dev/null && sha256sum "$tmp/w.tgz" || shasum -a 256 "$tmp/w.tgz") | cut -d' ' -f1)
[ "$expected" = "$actual" ] || { echo "checksum mismatch for $name" >&2; exit 1; }
mkdir -p "$dest"
tar -xzf "$tmp/w.tgz" -C "$tmp"
cp "$tmp/$name/wasm-bindgen" "$dest/"
rm -rf "$tmp"
echo "wasm-bindgen $version installed in $dest"
