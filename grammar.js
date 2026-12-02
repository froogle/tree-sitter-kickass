/**
 * KickAssembler (6502/6510) grammar for tree-sitter.
 *
 * Forked from RubixDev/tree-sitter-asm (MIT). Syntax follows the KickAssembler
 * manual: `//` and `/* *\/` comments, `;` as a statement separator, `#` for
 * immediates and preprocessor directives, `.`-directives, `{ }` scopes, and the
 * script language (.var/.const/.eval/.for/.if/.macro/.function/.struct ...).
 *
 * Statements are not newline-terminated (KickAssembler allows several per
 * line), so newlines are plain whitespace.
 */

const PREC = {
  assign: 1,
  ternary: 2,
  or: 3,
  and: 4,
  bit_or: 5,
  bit_xor: 6,
  bit_and: 7,
  equal: 8,
  compare: 9,
  shift: 10,
  add: 11,
  mul: 12,
  unary: 13,
  postfix: 14,
  call: 15,
};

// Manual appendix A.3: standard 6502 + illegal opcodes (incl. aliases).
const MNEMONICS = [
  'adc', 'and', 'asl', 'bcc', 'bcs', 'beq', 'bit', 'bmi', 'bne', 'bpl', 'brk',
  'bvc', 'bvs', 'clc', 'cld', 'cli', 'clv', 'cmp', 'cpx', 'cpy', 'dec', 'dex',
  'dey', 'eor', 'inc', 'inx', 'iny', 'jmp', 'jsr', 'lda', 'ldx', 'ldy', 'lsr',
  'nop', 'ora', 'pha', 'php', 'pla', 'plp', 'rol', 'ror', 'rti', 'rts', 'sbc',
  'sec', 'sed', 'sei', 'sta', 'stx', 'sty', 'tax', 'tay', 'tsx', 'txa', 'txs',
  'tya',
  'ahx', 'sha', 'alr', 'asr', 'anc2', 'anc', 'arr', 'axs', 'sbx', 'dcp', 'dcm',
  'isc', 'ins', 'isb', 'las', 'lae', 'lds', 'lax', 'lxa', 'rla', 'rra', 'sax',
  'sbc2', 'shx', 'shy', 'slo', 'sre', 'tas', 'shs', 'xaa', 'ane',
];

const IDENT = /[A-Za-z_][A-Za-z0-9_]*/;

module.exports = grammar({
  name: 'kickass',

  extras: $ => [/\s/, $.line_comment, $.block_comment],

  rules: {
    program: $ => repeat($._statement),

    _statement: $ => choice(
      $.label,
      $.instruction,
      $.block,
      $.preproc,
      $.pc_assignment,
      $.declaration,
      $.eval,
      $.for,
      $.if,
      $.while,
      $.definition,
      $.return,
      $.struct,
      $.enum,
      $.import,
      $.directive,
      $.macro_call,
      ';',
    ),

    block: $ => seq('{', repeat($._statement), '}'),

    // `name:` , `!name:` and the anonymous multi-label `!:`
    label: _ => token(choice(seq(optional('!'), IDENT, ':'), '!:')),

    // ---- instructions -----------------------------------------------------
    // `prec.right`: after a mnemonic prefer reading an operand over ending an
    // implied-mode instruction.
    instruction: $ => prec.right(seq(field('mnemonic', $.mnemonic), optional($._operand))),

    // Optional addressing-mode suffix, e.g. `lda.abs`, `stx.zp`.
    mnemonic: _ => token(seq(choice(...MNEMONICS), optional(/\.[a-z]+/))),

    _operand: $ => choice(
      $.immediate,
      seq($._expression, optional(seq(',', $.register))),
      $.indirect_x,
    ),

    immediate: $ => seq('#', $._expression),
    indirect_x: $ => seq('(', $._expression, ',', $.register, ')'),
    register: _ => choice('x', 'y', 'X', 'Y'),

    // ---- preprocessor -----------------------------------------------------
    // Arguments must follow on the same line; the trailing space/tab is part of
    // the token so `#imported` stays an immediate.
    preproc: $ => prec.right(seq(
      field('directive', $.preproc_directive),
      optional(seq($._expression, optional($.string))), // #importif !DEBUG "f"
    )),
    preproc_directive: _ => token(choice(
      /#(importonce|endif|else)/,
      /#(importif|import|if|elif|define|undef)[ \t]/,
    )),

    // ---- directives -------------------------------------------------------
    pc_assignment: $ => prec.right(seq(
      choice('*=', seq('.pc', '=')),
      $._expression,
      optional($.string),
    )),

    declaration: $ => seq(
      field('keyword', choice('.var', '.const', '.label')),
      field('name', $.identifier),
      '=',
      field('value', $._expression),
    ),

    eval: $ => seq('.eval', $._expression_or_assignment),

    for: $ => seq(
      '.for',
      '(',
      optional(sep1(',', seq(optional('var'), $.assignment))),
      ';',
      optional($._expression),
      ';',
      optional(sep1(',', $._expression_or_assignment)),
      ')',
      $._statement,
    ),

    if: $ => prec.right(seq(
      '.if', '(', $._expression, ')', $._statement,
      optional(seq('else', $._statement)),
    )),

    while: $ => seq('.while', '(', $._expression, ')', $._statement),

    // .macro / .function / .pseudocommand
    definition: $ => seq(
      field('keyword', choice('.macro', '.function', '.pseudocommand')),
      field('name', $.identifier),
      optional(choice(
        seq('(', optional(sep1(',', $.identifier)), ')'),
        sep1(':', $.identifier),
      )),
      $.block,
    ),

    return: $ => prec.right(seq('.return', optional($._expression))),

    struct: $ => seq(
      '.struct',
      field('name', $.identifier),
      '{', optional(sep1(',', $.identifier)), '}',
    ),

    enum: $ => seq(
      '.enum',
      '{', optional(sep1(',', choice($.identifier, $.assignment))), '}',
    ),

    // .import binary "file", 0, $400
    import: $ => prec.right(seq(
      '.import',
      field('kind', $.identifier),
      sep1(',', $._expression),
    )),

    // Every other dot-directive: .byte/.word/.text/.fill/.align/.assert/
    // .print/.encoding/.pseudopc/.namespace/.segment/.file ...
    directive: $ => prec.right(seq(
      field('name', $.directive_name),
      optional(sep1(',', $._expression)),
      optional($.option_list),
      optional($.block),
    )),
    directive_name: _ => /\.[A-Za-z_][A-Za-z0-9_]*/,

    // `[start=$1000, name="x"]` as used by .segment/.segmentdef/.file
    option_list: $ => seq('[', optional(sep1(',', $._expression_or_assignment)), ']'),

    macro_call: $ => seq(
      field('name', $.identifier),
      '(', optional(sep1(',', $._expression)), ')',
    ),

    // ---- expressions ------------------------------------------------------
    _expression_or_assignment: $ => choice($._expression, $.assignment),

    assignment: $ => prec.right(PREC.assign, seq(
      field('left', $._expression),
      field('operator', choice('=', '+=', '-=', '*=', '/=')),
      field('right', $._expression),
    )),

    _expression: $ => choice(
      $.identifier,
      $.number,
      $.string,
      $.char,
      $.boolean,
      $.program_counter,
      $.multilabel_ref,
      $.member,
      $.call,
      $.parenthesized,
      $.unary,
      $.binary,
      $.ternary,
      $.postfix,
    ),

    parenthesized: $ => seq('(', $._expression, ')'),

    // No whitespace before the dot, so `foo\n.byte` stays two statements.
    member: $ => prec(PREC.call, seq(
      field('object', $._expression),
      field('property', alias(token.immediate(prec(1, /\.[A-Za-z_][A-Za-z0-9_]*/)), $.property)),
    )),

    call: $ => prec(PREC.call, seq(
      field('function', $._expression),
      token.immediate('('),
      optional(sep1(',', $._expression)),
      ')',
    )),

    unary: $ => prec(PREC.unary, seq(
      field('operator', choice('-', '!', '<', '>', '~')),
      $._expression,
    )),

    postfix: $ => prec.left(PREC.postfix, seq($._expression, field('operator', choice('++', '--')))),

    binary: $ => choice(...[
      ['||', PREC.or],
      ['&&', PREC.and],
      ['|', PREC.bit_or],
      ['^', PREC.bit_xor],
      ['&', PREC.bit_and],
      ['==', PREC.equal],
      ['!=', PREC.equal],
      ['<', PREC.compare],
      ['>', PREC.compare],
      ['<=', PREC.compare],
      ['>=', PREC.compare],
      ['<<', PREC.shift],
      ['>>', PREC.shift],
      ['+', PREC.add],
      ['-', PREC.add],
      ['*', PREC.mul],
      ['/', PREC.mul],
    ].map(([op, p]) => prec.left(p, seq(
      field('left', $._expression),
      field('operator', op),
      field('right', $._expression),
    )))),

    ternary: $ => prec.right(PREC.ternary, seq(
      $._expression, '?', $._expression, ':', $._expression,
    )),

    identifier: _ => IDENT,
    number: _ => token(choice(
      /\$[0-9A-Fa-f]+/,
      /%[01]+/,
      /[0-9]+(\.[0-9]+)?/,
    )),
    string: _ => /"[^"\n]*"/,
    char: _ => /'[^'\n]'/,
    boolean: _ => choice('true', 'false'),
    program_counter: _ => '*',
    // !label- / !label+ / !- / !++ references to multi-labels
    multilabel_ref: _ => /![A-Za-z0-9_]*[+-]+/,

    line_comment: _ => token(seq('//', /.*/)),
    block_comment: _ => token(seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/')),
  },
});

function sep1(separator, rule) {
  return seq(rule, repeat(seq(separator, rule)));
}
