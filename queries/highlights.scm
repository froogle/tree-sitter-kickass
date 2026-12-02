; Helix: later patterns take precedence, so general captures come first.

(identifier) @variable

((identifier) @constant
  (#match? @constant "^[A-Z_][A-Z0-9_]*$"))

(property) @variable.other.member

; ---- instructions ---------------------------------------------------------
(mnemonic) @keyword
(register) @variable.builtin
(program_counter) @variable.builtin
(immediate "#" @operator)

; ---- labels ---------------------------------------------------------------
(label) @label
(multilabel_ref) @label

; ---- directives -----------------------------------------------------------
(preproc_directive) @keyword.directive
(directive_name) @function.builtin
(import kind: (identifier) @variable.parameter)

[
  ".var"
  ".const"
  ".label"
  "var"
] @keyword.storage

[
  ".macro"
  ".function"
  ".pseudocommand"
  ".struct"
  ".enum"
] @keyword.function

[
  ".if"
  "else"
] @keyword.control.conditional

[
  ".for"
  ".while"
] @keyword.control.repeat

".return" @keyword.control.return

[
  ".eval"
  ".import"
  ".pc"
  "*="
] @function.builtin

; ---- definitions and calls ------------------------------------------------
; The name patterns repeat after the catch-alls so the name wins.
(definition (identifier) @variable.parameter)
(definition name: (identifier) @function)
(struct (identifier) @variable.other.member)
(struct name: (identifier) @type)
(macro_call name: (identifier) @function)
(call function: (identifier) @function)
(call function: (member property: (property) @function.method))

; ---- literals -------------------------------------------------------------
(number) @constant.numeric
(char) @constant.character
(string) @string
(boolean) @constant.builtin.boolean

[
  (line_comment)
  (block_comment)
] @comment

; ---- operators and punctuation --------------------------------------------
(unary operator: _ @operator)
(binary operator: _ @operator)
(postfix operator: _ @operator)
(assignment operator: _ @operator)
(ternary ["?" ":"] @operator)
(declaration "=" @operator)

["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ";"] @punctuation.delimiter
