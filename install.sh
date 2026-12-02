#!/usr/bin/env bash
# Install KickAssembler syntax highlighting for the Helix editor.
#
#   git clone https://github.com/froogle/tree-sitter-kickass
#   cd tree-sitter-kickass && ./install.sh
#
# What it does (all under your Helix config dir, nothing system-wide):
#   1. Adds a `kickass` language + grammar to languages.toml, pointing at this
#      clone, and moves *.asm away from Helix's default NASM (x86) language.
#   2. Symlinks this repo's queries/ to runtime/queries/kickass.
#   3. Compiles the grammar to runtime/grammars/kickass.{so,dylib} with your C
#      compiler (`hx --grammar build` would rebuild every grammar Helix knows).
#
# Re-running is safe: the languages.toml block is replaced, not duplicated.
# Keep the clone: the queries are symlinked to it and Helix's config points at it.
# After a `git pull`, run ./install.sh again to rebuild.
#
# ./install.sh --uninstall removes everything it added.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/helix"
LANGUAGES="$CONFIG_DIR/languages.toml"
QUERIES_LINK="$CONFIG_DIR/runtime/queries/kickass"
BEGIN="# >>> tree-sitter-kickass >>>"
END="# <<< tree-sitter-kickass <<<"

die() { echo "error: $*" >&2; exit 1; }

# Arch packages Helix as `helix`; most other installs call it `hx`.
HX=""
for bin in hx helix; do
  if command -v "$bin" >/dev/null && "$bin" --version 2>/dev/null | grep -qi helix; then
    HX="$bin"; break
  fi
done

remove_block() {
  [ -f "$LANGUAGES" ] || return 0
  awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1} !skip{print} $0==e{skip=0}' \
    "$LANGUAGES" > "$LANGUAGES.tmp" && mv "$LANGUAGES.tmp" "$LANGUAGES"
}

if [ "${1:-}" = "--uninstall" ]; then
  remove_block
  [ -L "$QUERIES_LINK" ] && rm "$QUERIES_LINK"
  rm -f "$CONFIG_DIR/runtime/grammars/kickass".{so,dylib,dll}
  echo "Removed tree-sitter-kickass from $CONFIG_DIR"
  exit 0
fi

[ -n "$HX" ] || die "Helix not found on PATH (looked for 'hx' and 'helix')."
[ -f "$REPO_DIR/src/parser.c" ] || die "$REPO_DIR/src/parser.c missing; run from a full clone of the repo."
CC="${CC:-}"
if [ -z "$CC" ]; then
  for c in cc gcc clang; do command -v "$c" >/dev/null && { CC="$c"; break; }; done
fi
[ -n "$CC" ] || die "A C compiler (cc/gcc/clang) is needed to build the grammar."

mkdir -p "$CONFIG_DIR/runtime/queries"
touch "$LANGUAGES"

# Refuse to fight a hand-written kickass entry outside our managed block.
if awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1} !skip && /name *= *"kickass"/{found=1} $0==e{skip=0} END{exit !found}' "$LANGUAGES"; then
  die "$LANGUAGES already defines a \"kickass\" language outside this installer's block; remove it first."
fi

remove_block
cat >> "$LANGUAGES" <<EOF
$BEGIN
# Managed by $REPO_DIR/install.sh (re-run to update, --uninstall to remove).
# Helix maps .asm to NASM (x86) by default; hand it to KickAssembler instead.
[[language]]
name = "nasm"
file-types = ["nasm", "S"]

[[language]]
name = "kickass"
scope = "source.kickass"
file-types = ["asm", "inc"]
comment-token = "//"
block-comment-tokens = { start = "/*", end = "*/" }
indent = { tab-width = 4, unit = "    " }
grammar = "kickass"

[[grammar]]
name = "kickass"
source = { path = "$REPO_DIR" }
$END
EOF

if [ -e "$QUERIES_LINK" ] && [ ! -L "$QUERIES_LINK" ]; then
  die "$QUERIES_LINK exists and is not a symlink; move it aside and re-run."
fi
ln -sfn "$REPO_DIR/queries" "$QUERIES_LINK"

mkdir -p "$CONFIG_DIR/runtime/grammars"
if [ "$(uname -s)" = "Darwin" ]; then
  "$CC" -dynamiclib -O2 -I "$REPO_DIR/src" "$REPO_DIR/src/parser.c" -o "$CONFIG_DIR/runtime/grammars/kickass.dylib"
else
  "$CC" -shared -fPIC -O2 -I "$REPO_DIR/src" "$REPO_DIR/src/parser.c" -o "$CONFIG_DIR/runtime/grammars/kickass.so"
fi
"$HX" --health kickass
echo
echo "Done. Restart Helix and open a .asm file."
