import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";

// "f" starts with 4 characters, followed by a number, "g" only has character-like components
const DECLARATIONS = `REPORT zfoo.
TYPES ty_c10 TYPE c LENGTH 10.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, i TYPE i, END OF ty_f.
TYPES: BEGIN OF ty_g, c TYPE c LENGTH 4, d TYPE c LENGTH 4, END OF ty_g.
TYPES: BEGIN OF ty_n, g TYPE ty_g, i TYPE i, END OF ty_n.
CONSTANTS: zero TYPE i VALUE 0, eleven TYPE i VALUE 11, twelve TYPE i VALUE 12, minus TYPE i VALUE -1, const TYPE ty_c10 VALUE 'A'.
DATA: c10 TYPE ty_c10, f TYPE ty_f, g TYPE ty_g, nested TYPE ty_n, d TYPE d, n6 TYPE n LENGTH 6, x4 TYPE x LENGTH 4, i TYPE i.
DATA: u TYPE utclong, str TYPE string, off TYPE i, len TYPE i, p TYPE p LENGTH 8, void TYPE cl_void=>ty.
DATA: BEGIN OF num_first, i TYPE i, a TYPE c LENGTH 4, END OF num_first.
DATA: ref TYPE REF TO ty_f, ref10 TYPE REF TO ty_c10, tab TYPE STANDARD TABLE OF ty_f WITH EMPTY KEY.
DATA: head TYPE STANDARD TABLE OF ty_c10 WITH HEADER LINE, headg TYPE STANDARD TABLE OF ty_g WITH HEADER LINE.
FIELD-SYMBOLS: <c> TYPE ty_c10, <f> TYPE ty_f, <g> TYPE ty_g, <any> TYPE any, <gc> TYPE c.
DATA: rd TYPE REF TO data, rstr TYPE REF TO string, tabrd TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA: BEGIN OF withref, r TYPE REF TO data, END OF withref.
FIELD-SYMBOLS: <data> TYPE data, <simple> TYPE simple, <clike> TYPE clike, <cseq> TYPE csequence, <n> TYPE n, <untyped>.
FIELD-SYMBOLS: <x> TYPE x, <p> TYPE p, <dec> TYPE decfloat, <num> TYPE numeric, <xseq> TYPE xsequence, <str> TYPE string.
FIELD-SYMBOLS: <anytab> TYPE ANY TABLE, <std> TYPE STANDARD TABLE, <ro> TYPE REF TO object, <rd> TYPE REF TO data.
CLASS lcl_generic DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA r TYPE REF TO data.
    METHODS m IMPORTING VALUE(val) TYPE data EXPORTING e1 TYPE data e2 TYPE csequence
      CHANGING c1 TYPE data c2 TYPE simple c3 TYPE csequence c4 TYPE REF TO data.
ENDCLASS.
CLASS lcl_generic IMPLEMENTATION.
  METHOD m.
    WRITE 'A' TO val.
    WRITE 'A' TO e1+1(1).
    WRITE 'A' TO e2.
    WRITE 'A' TO c1.
    WRITE 'A' TO c1+1(1).
    WRITE 'A' TO c2(1).
    WRITE 'A' TO c3+1.
    WRITE 'A' TO c4->*.
  ENDMETHOD.
ENDCLASS.
FORM generic USING u1 TYPE data CHANGING c1 TYPE simple c2 TYPE csequence.
  WRITE 'A' TO u1.
  WRITE 'A' TO c1+1(1).
  WRITE 'A' TO c2(1).
ENDFORM.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA sc TYPE ty_c10.
    DATA oc TYPE ty_c10.
    METHODS m IMPORTING VALUE(val) TYPE ty_c10 imp TYPE ty_c10 CHANGING chg TYPE ty_c10 struc TYPE ty_f gen TYPE c any TYPE any.
ENDCLASS.
DATA oref TYPE REF TO lcl.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    WRITE 'A' TO val+12(1).
    WRITE 'A' TO chg(11).
    WRITE 'A' TO struc-a(5).
    WRITE 'A' TO gen+12(1).
    WRITE 'A' TO any+12(1).
    WRITE 'A' TO oc+12(1).
    SUBMIT (imp+12(1)).
  ENDMETHOD.
ENDCLASS.
FORM sub USING p1 TYPE ty_c10 p2 CHANGING p3 TYPE ty_f.
  WRITE 'A' TO p1+12(1).
  WRITE 'A' TO p2+12(1).
  WRITE 'A' TO p3-a(5).
ENDFORM.
START-OF-SELECTION.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

/** the messages of each statement, all of them are in one program, the declarations must not have any */
function run(statements: readonly string[]): string[][] {
  const ret: string[][] = statements.map(() => []);
  const file = new MemoryFile("zfoo.prog.abap", DECLARATIONS + statements.join("\n"));
  for (const issue of new Registry().addFile(file).parse().findIssues()) {
    if (["parser_error", "check_syntax", "unknown_types"].includes(issue.getKey())) {
      const index = issue.getStart().getRow() - FIRST_ROW;
      expect(index, issue.getMessage()).to.be.at.least(0);
      ret[index].push(issue.getMessage());
    }
  }
  return ret;
}

function check(title: string, statements: readonly string[], expected?: RegExp) {
  it(title, () => {
    const wrong = run(statements)
      .map((messages, index) => ({statement: statements[index], messages}))
      .filter(({messages}) => expected === undefined ? messages.length > 0
        : messages.length !== 1 || !expected.test(messages[0]));
    expect(wrong).to.deep.equal([]);
  });
}

const BOUNDS = /^(Offset \d+|Length \d+) (is outside|exceeds)/;
const NEGATIVE = /^The negative offset or length ".*" is not possible here$/;
const NOT_CHARACTER_LIKE = /must be a character-like field/;

describe("check_syntax, offset and length of the target of WRITE TO", () => {

  check("not compared with the length of the field", [
    "c10+1(1)", "c10+12(1)", "c10+10", "c10+12", "c10(11)", "c10+9(2)", "c10+0(11)", "c10+12(0)", "c10(0)",
    "c10+twelve(1)", "c10+twelve", "c10(eleven)", "c10+zero(1)", "c10(zero)", "c10+minus(1)", "c10(minus)",
    "c10+off(11)", "c10+12(len)", "c10+off(len)", "c10+off",
    "f-a(5)", "f-a+4(1)", "nested-g-c(5)", "nested-g+8(1)", "nested-g(9)", "nested-g+8",
    "g", "g(8)", "g(9)", "g+9(1)", "g+8", "g+3",
    "d+8(1)", "d(9)", "n6+7(1)", "sy-datum+9(1)", "sy-msgv1+60(1)",
    "ref->a+4(1)", "ref->a+4", "ref->*-a(5)", "ref10->*+12(1)", "ref10->*(11)", "lcl=>sc+12(1)", "oref->oc(11)",
    "<c>+12(1)", "<f>-a(5)", "<g>(9)", "<any>+12(1)", "<gc>+12(1)", "head+12(1)", "headg+8(1)", "void+12(1)",
  ].map(target => `WRITE 'A' TO ${target}.`));

  check("a negative number", [
    "c10+-1(1)", "c10(-1)", "c10+-1", "c10+-4(-1)", "c10+1(-1)", "c10+-0(1)", "c10(-0)", "c10+-1(0)", "c10+-1(off)", "c10+off(-1)",
    "c10+-999(999)", "c10+-1()", "f-a+-1(1)", "g+-1(1)", "g(-1)", "g+-1", "d+-1(1)", "n6(-1)", "sy-datum+-1(1)",
    "ref->a+-1(1)", "ref10->*+-1(1)", "ref10->*(-1)", "lcl=>sc+-1(1)", "oref->oc(-1)",
    "<c>+-1(1)", "<f>-a(-1)", "<any>+-1(1)", "<gc>+-1", "head+-1(1)", "void+-1(1)", "ref->('RC')->*+-1(1)", "f-('RC')->*(-1)",
  ].map(target => `WRITE 'A' TO ${target}.`));

  check("error, a negative number with the length *, behind an expression or a dynamic component", [
    "c10+-4(*)", "<c>+-4(*)", "tab[ 1 ]-a+-1(1)", "tab[ 1 ]-a(-1)", "CAST ty_f( ref )->a+-1(1)", "NEW lcl( )->oc+-1(1)",
    "ref->('A')+-1(1)", "ref->('A')(-1)", "f-('A')+-1(1)", "ref->('G')-c+-1(1)",
  ].map(target => `WRITE 'A' TO ${target}.`), NEGATIVE);

  const generic = ["<any>", "<data>", "<simple>", "<clike>", "<cseq>", "<gc>", "<n>", "<untyped>",
    "rd->*", "<rd>->*", "withref-r->*", "lcl_generic=>r->*"];
  for (const suffix of ["", "+1(1)", "(1)", "+1", "+off(len)", "+-1(1)"]) {
    check(`a generic type that can be character-like, "${suffix}"`, generic.map(target => `WRITE 'A' TO ${target}${suffix}.`));
  }

  for (const suffix of ["", "+1(1)"]) {
    check(`error, a generic type that cannot be character-like, "${suffix}"`, [
      "<x>", "<p>", "<dec>", "<num>", "<xseq>", "<anytab>", "<std>", "<ro>", "<rd>", "rd", "i", "f",
    ].map(target => `WRITE 'A' TO ${target}${suffix}.`), NOT_CHARACTER_LIKE);
  }

  check("error, a string behind a field symbol or a reference", ["WRITE 'A' TO <str>.", "WRITE 'A' TO rstr->*."], NOT_CHARACTER_LIKE);

  check("a generic type, inline field symbols and additions", [
    "ASSIGN rd->* TO FIELD-SYMBOL(<l1>). WRITE 'A' TO <l1>.",
    "LOOP AT <anytab> ASSIGNING FIELD-SYMBOL(<l2>). WRITE 'A' TO <l2>+1(1). ENDLOOP.",
    "WRITE i TO <data> LEFT-JUSTIFIED.",
    "WRITE p TO <simple> CURRENCY 'EUR'.",
    "WRITE c10 TO <cseq>+1(5) USING EDIT MASK '__:__'.",
    "WRITE: 'A' TO c10, 'B' TO rd->*.",
  ]);

  check("error, a generic type with the length *, behind an expression or with INDEX", [
    "WRITE 'A' TO <data>(*).",
    "WRITE 'A' TO tabrd[ 1 ]->*.",
    "WRITE 'A' TO CAST data( rd )->*.",
    "WRITE 'A' TO <data> INDEX 1.",
  ], NOT_CHARACTER_LIKE);

  check("with additions", [
    `WRITE 'A' TO c10+12(1) LEFT-JUSTIFIED.`,
    `WRITE p TO c10+12(1) CURRENCY 'EUR'.`,
    `WRITE c10 TO c10(11) USING EDIT MASK '__:__'.`,
    `WRITE d TO c10(11) DD/MM/YYYY.`,
    `WRITE (c10) TO c10+12(1).`,
    `WRITE: 'A' TO c10+12(1), 'B' TO c10(11).`,
  ]);

  check("error, the whole field is not character-like", [
    "i(4)", "i+0", "i+1(1)", "x4+1(1)", "u(8)", "sy-index(4)", "nested-i(4)",
    "f", "f(2)", "f(4)", "f(5)", "f+1(2)", "f+4(1)", "f+40(1)", "f+1", "f+off(1)", "f(len)", "f(0)",
    "f+-1(1)", "f(-1)", "i+-1(1)", "x4+-1(1)", "u(-1)",
    "nested(2)", "num_first(2)", "num_first+4(1)", "ref->*(4)", "<f>(2)", "<f>+1(1)",
  ].map(target => `WRITE 'A' TO ${target}.`), NOT_CHARACTER_LIKE);

  check("error, a string", [`WRITE 'A' TO str+1(1).`, `WRITE 'A' TO str+-1(1).`], /offset\/length in writer position not possible/);

  check("error, a constant", [`WRITE 'A' TO const+12(1).`, `WRITE 'A' TO const+-1(1).`], /cannot be modified/);

  check("error, an unknown offset or length", [
    `WRITE 'A' TO c10+nope(1).`,
    `WRITE 'A' TO c10(nope).`,
  ], /"nope" not found/);

  check("error, the length * and expressions as the target are checked like everywhere else", [
    `WRITE 'A' TO c10+12(*).`,
    `WRITE 'A' TO f-a+4(*).`,
    `WRITE 'A' TO <c>+12(*).`,
    `WRITE 'A' TO tab[ 1 ]-a(5).`,
    `WRITE 'A' TO CAST ty_f( ref )->a(5).`,
    `WRITE 'A' TO NEW lcl( )->oc(11).`,
  ], BOUNDS);

  check("error, the other operands of WRITE and other statements", [
    `WRITE c10+12(1).`,
    `WRITE c10+12(1) TO c10.`,
    `WRITE c10(11) TO c10+12(1).`,
    `WRITE p TO c10+12(1) CURRENCY c10+12(3).`,
    `WRITE c10 TO c10+12(1) USING EDIT MASK c10+12(1).`,
    `c10+12(1) = 'A'.`,
    `MOVE 'A' TO c10+12(1).`,
    `CLEAR c10+12(1).`,
    `CONCATENATE 'A' 'B' INTO c10+12(1).`,
    `<c>+12(1) = 'A'.`,
    `ASSIGN c10+12(1) TO <any>.`,
  ], BOUNDS);

});

describe("check_syntax, offset and length of the name in SUBMIT", () => {

  check("with a length, nothing is compared with the field", [
    "c10+12(1)", "c10(11)", "c10(0)", "c10+12(0)", "c10+twelve(1)", "c10(eleven)", "c10+off(11)", "c10+12(len)", "c10(*)", "c10+12(*)",
    "const+12(1)", "f-a(5)", "f(2)", "f(5)", "f+4(1)", "f+off(5)", "num_first(2)", "nested(9)", "g(9)", "g+8(1)", "g+8(*)",
    "d+8(1)", "n6(7)", "x4(5)", "i(1)", "i+1(1)", "u(1)", "str+1(1)",
    "ref->a+4(1)", "ref->*(5)", "ref10->*+12(1)", "lcl=>sc+12(1)", "oref->oc(11)", "tab[ 1 ]-a(5)",
    "<c>+12(1)", "<f>-a(5)", "<f>(5)", "<g>(9)", "<any>+12(1)", "head+12(1)", "void+12(1)",
  ].map(name => `SUBMIT (${name}) AND RETURN.`));

  check("a negative number with a length", [
    "c10+-1(1)", "c10(-1)", "c10+-1(-1)", "c10+1(-1)", "c10+-1(0)", "c10+-1(*)", "c10+-1(off)", "c10+off(-1)", "const+-1(1)",
    "f-a+-1(1)", "f+-1(1)", "f(-1)", "g+-1(1)", "i+-1(1)", "str(-1)", "ref->a+-1(1)", "ref10->*(-1)", "lcl=>sc+-1(1)", "oref->oc(-1)",
    "tab[ 1 ]-a+-1(1)", "tab[ 1 ]-a(-1)", "<c>+-1(1)", "<any>(-1)", "head+-1(1)", "void+-1(1)",
    "c10+-0", "ref->(c10)+-1(1)", "f-(c10)(-1)", "f-(c10)+-1",
  ].map(name => `SUBMIT (${name}) AND RETURN.`));

  check("error, a negative offset without a length, or behind a literal", [
    "c10+-1", "const+-1", "d+-1", "g+-1", "f+-1", "i+-1", "f-a+-1", "ref->a+-1", "ref10->*+-1", "lcl=>sc+-1", "tab[ 1 ]-a+-1",
    "<c>+-1", "<gc>+-1", "<any>+-1", "<f>-a+-1", "head+-1", "ref->('A')+-1(1)", "f-('A')(-1)",
  ].map(name => `SUBMIT (${name}).`), NEGATIVE);

  check("an offset without a length, inside of the field", [
    "c10", "c10+0", "c10+1", "c10+off", "g+1", "<gc>+12", "<any>+12",
  ].map(name => `SUBMIT (${name}).`));

  check("error, an offset without a length, outside of the field", [
    "c10+10", "c10+12", "c10+twelve", "d+8", "n6+6", "g+8", "f+4", "ref->a+4", "lcl=>sc+12", "<c>+12", "<f>-a+4", "<g>+9",
  ].map(name => `SUBMIT (${name}).`), BOUNDS);

  check("error, the other operands of SUBMIT and other statements with a name", [
    `SUBMIT zbar USING SELECTION-SET c10+12(1).`,
    `SUBMIT zbar WITH p = c10+12(1).`,
    `SUBMIT (c10+12(1)) WITH p = c10+12(1).`,
    `PERFORM foo IN PROGRAM (c10+12(1)).`,
    `CALL FUNCTION c10+12(1).`,
  ], BOUNDS);

});
