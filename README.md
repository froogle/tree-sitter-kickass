# tree-sitter-kickass

Syntax highlighting for [KickAssembler](http://theweb.dk/KickAssembler/) source
(6502/6510, Commodore 64) in the [Helix](https://helix-editor.com) editor, as a
[tree-sitter](https://tree-sitter.github.io) grammar.

This is a fork of [RubixDev/tree-sitter-asm](https://github.com/RubixDev/tree-sitter-asm),
a generic assembly grammar. That grammar is built for x86/ARM-style syntax: it
treats `#` and `;` as comment starters, so in KickAssembler code `lda #<label`,
`ldx #CONSTANT` and `#import` lines all render as comments, and `{ }` scopes,
`.for` loops and the script language fail to parse. This fork replaces the
grammar with one written against the KickAssembler manual and adds highlight
queries that use Helix's capture names.

## Install (Helix)

Needs Helix, git and a C compiler (`cc`, `gcc` or `clang`). Linux and macOS.

```sh
git clone https://github.com/froogle/tree-sitter-kickass
cd tree-sitter-kickass
./install.sh
```

Restart Helix and open a `.asm` file. `hx --health kickass` should show the
parser and highlight queries as ✓.

The installer only touches your Helix config directory
(`$XDG_CONFIG_HOME/helix`, usually `~/.config/helix`):

- adds a marked block to `languages.toml` defining the `kickass` language for
  `*.asm` and `*.inc` files (and moves `.asm` off Helix's default NASM/x86
  language);
- symlinks this repo's `queries/` to `runtime/queries/kickass`;
- compiles `src/parser.c` to `runtime/grammars/kickass.so` (`.dylib` on macOS).

Keep the clone where it is; Helix's config points at it. To update, `git pull`
and run `./install.sh` again. To remove everything it added:
`./install.sh --uninstall`.

If you use `.s` for KickAssembler files, add it to `file-types` in the block
the installer wrote (and take it off the `nasm` line).

## What's recognised

- All standard 6502 opcodes plus KickAssembler's illegal opcodes and their
  aliases, with addressing-mode suffixes (`lda.abs`, `stx.zp`)
- Operands: `#$ff`, `#%0101`, `#'A'`, `#<label`, `#>label`, `#NAME`,
  `addr,x`, `(zp),y`, `(zp,x)`, `*`
- Labels, multi-labels (`!loop:`, `!:`) and references (`!loop-`, `!+`)
- Preprocessor: `#import`, `#importonce`, `#importif`, `#if`/`#elif`/`#else`/`#endif`,
  `#define`, `#undef`
- Directives: `.byte`/`.word`/`.text`/`.fill`/... (any `.name`), `.var`, `.const`,
  `.label`, `.eval`, `.for`, `.if`/`else`, `.while`, `.macro`, `.function`,
  `.pseudocommand`, `.return`, `.struct`, `.enum`, `.import binary "f", 0, $400`,
  `.segmentdef Name [start=$1000]`, `*=` and `.pc =`
- `{ }` scopes, `;` as a statement separator, expressions with KickAssembler's
  operators, calls and member access (`list.get(i).size()`)
- `//` and `/* */` comments

## Known limitations

- Mnemonics are matched in lower case only.
- An implied-mode instruction directly followed by a macro call (`rts` then
  `MyMacro()`) highlights the call as the instruction's operand.
- Pseudocommand calls (`mov #1 : $d020`) aren't modelled.
- Highlighting only: no indent or textobject queries.

## Development

```sh
tree-sitter generate   # after editing grammar.js
tree-sitter test       # corpus in test/corpus/
./install.sh           # rebuild and reinstall into Helix
```

## License

MIT, as upstream. Original grammar © 2023 RubixDev; see [LICENSE](LICENSE).
