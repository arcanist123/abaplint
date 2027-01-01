import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";

// "f" starts with 4 characters, followed by a number, it does not fit a longer character field
const DECLARATIONS = `REPORT zfoo.
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c3 TYPE c LENGTH 3.
TYPES ty_c10 TYPE c LENGTH 10.
TYPES ty_n6 TYPE n LENGTH 6.
TYPES ty_x4 TYPE x LENGTH 4.
TYPES ty_p5 TYPE p LENGTH 5.
TYPES ty_c10_tab TYPE STANDARD TABLE OF ty_c10 WITH EMPTY KEY.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, i TYPE i, END OF ty_f.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS c2 IMPORTING p TYPE ty_c2.
    CLASS-METHODS c3 IMPORTING p TYPE ty_c3.
    CLASS-METHODS cseq IMPORTING p TYPE csequence.
    CLASS-METHODS get IMPORTING p TYPE clike RETURNING VALUE(r) TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD c2.
  ENDMETHOD.
  METHOD c3.
  ENDMETHOD.
  METHOD cseq.
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
CONSTANTS: one TYPE i VALUE 1, twelve TYPE i VALUE 12.
DATA: f TYPE ty_f, c10 TYPE ty_c10, str TYPE string, xstr TYPE xstring, i TYPE i, off TYPE i, void TYPE cl_void=>ty.
DATA: tab TYPE STANDARD TABLE OF ty_f WITH EMPTY KEY, tab10 TYPE ty_c10_tab, r10 TYPE REF TO ty_c10.
FIELD-SYMBOLS: <c> TYPE ty_c10, <like> LIKE c10, <line> TYPE LINE OF ty_c10_tab, <likeline> LIKE LINE OF tab10.
FIELD-SYMBOLS: <n> TYPE ty_n6, <d> TYPE d, <t> TYPE t, <x> TYPE ty_x4, <i> TYPE i, <p> TYPE ty_p5, <f> TYPE ty_f.
FIELD-SYMBOLS: <str> TYPE string, <xstr> TYPE xstring, <any> TYPE any, <data> TYPE data, <clike> TYPE clike.
FIELD-SYMBOLS: <cseq> TYPE csequence, <xseq> TYPE xsequence, <simple> TYPE simple, <void> LIKE void, <old>.
TYPES: BEGIN OF ty_g, c TYPE c LENGTH 4, d TYPE c LENGTH 4, END OF ty_g.
TYPES ty_tab TYPE STANDARD TABLE OF ty_f WITH EMPTY KEY.
TYPES: BEGIN OF ty_s, a TYPE c LENGTH 4, i TYPE i, n TYPE ty_n6, d TYPE d, t TYPE t, x TYPE ty_x4, u TYPE utclong, p TYPE ty_p5,
  z TYPE c LENGTH 12, g TYPE ty_g, ref TYPE REF TO ty_f, ref4 TYPE REF TO ty_c2, tab TYPE ty_tab, void TYPE cl_void=>ty.
INCLUDE TYPE ty_g AS inc RENAMING WITH SUFFIX _x.
TYPES END OF ty_s.
DATA: s TYPE ty_s, stab TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY, head TYPE STANDARD TABLE OF ty_s WITH HEADER LINE, ref TYPE REF TO data.
FIELD-SYMBOLS: <s> TYPE ty_s, <line_s> LIKE LINE OF stab, <head> LIKE head, <refs> TYPE REF TO ty_s.
FIELD-SYMBOLS: <gc> TYPE c, <gn> TYPE n, <gx> TYPE x, <lgc> LIKE <gc>, <r> TYPE REF TO ty_c10.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

/** the messages of each statement, all of them are in one program */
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

const BOUNDS = /^(Offset \d+ is outside|Length \d+ exceeds)/;
const TYPES = /not type compatible|not compatible|Incompatible types/;

// inline declarations need a name of their own in each statement, "@" stands for it
const numbered = (statements: string[]) => statements.map((s, index) => s.replace(/@/g, "z" + index));

describe("check_syntax, offset and length behind a field symbol", () => {

  check("inside of the field", [
    ...["<c>", "<like>", "<line>", "<likeline>", "<r>->*"].flatMap(c => [
      `str = ${c}+9(1).`, `str = ${c}(10).`, `str = ${c}+0(*).`, `str = ${c}+one(9).`, `${c}+9(1) = 'A'.`, `${c}(10) = 'A'.`]),
    `str = <n>+5(1).`,
    `str = <d>+6(2).`,
    `str = <t>+4(2).`,
    `xstr = <x>+3(1).`,
    `<n>+5(1) = '1'.`,
    `<d>+0(4) = <d>+4(4) + 1.`,
    `<x>+3(1) = 'FF'.`,
    `<x>+1(2) = <x>+0(2) BIT-OR <x>+2(2).`,
    `str = |{ <d>+0(8) DATE = ISO }|.`,
    `str = <i>(4).`,
    `str = <p>(5).`,
  ]);

  check("outside of the field", [
    ...["<c>", "<like>", "<line>", "<likeline>", "<r>->*"].flatMap(c => [
      `str = ${c}+12(1).`, `str = ${c}+10.`, `str = ${c}(11).`, `str = ${c}+9(2).`, `str = ${c}+twelve(1).`,
      `${c}+12(1) = 'A'.`, `${c}(11) = 'A'.`]),
    `str = <n>+6(1).`,
    `str = <n>(7).`,
    `str = <d>+8(1).`,
    `str = <d>+6(3).`,
    `<d>+8(1) = '1'.`,
    `str = <t>+6(1).`,
    `xstr = <x>+4(1).`,
    `xstr = <x>(5).`,
    `<x>+4(1) = 'FF'.`,
    `WRITE <c>+12(1).`,
    `CLEAR <c>+12(1).`,
    `str = to_upper( <c>+12(1) ).`,
    `IF <c>+12(1) = 'A'. ENDIF.`,
    `lcl=>cseq( <c>+12(1) ).`,
    `CONCATENATE <c>+12(1) 'A' INTO str.`,
    `ASSIGN lcl=>get( <c>+12(1) )->* TO <any>.`,
  ], BOUNDS);

  check("a variable offset or length leaves the bounds to the runtime", [
    `str = <c>+off(11).`,
    `str = <c>+10(off).`,
    `str = <c>+off.`,
    `str = <c>(off).`,
    `<c>+off(11) = 'A'.`,
  ]);

  check("numbers have no substrings", [
    `str = <i>+1(1).`,
    `str = <i>(2).`,
    `<i>+1(1) = 1.`,
    `str = <p>(2).`,
    `ASSIGN <i>+1(1) TO <any>.`,
  ], /does not permit substrings/);

  check("field symbols whose length is not known", [
    ...["<gc>", "<gn>", "<lgc>", "<cseq>", "<clike>", "<simple>", "<any>", "<data>", "<void>", "<old>"].flatMap(c => [
      `str = ${c}+100(1).`, `str = ${c}(100).`, `${c}+100(1) = '1'.`]),
    ...["<gx>", "<xseq>"].flatMap(c => [`xstr = ${c}+100(1).`, `xstr = ${c}(100).`, `${c}+100(1) = 'FF'.`]),
    `str = <str>+100(1).`,
    `xstr = <xstr>+100(1).`,
  ]);

  check("ASSIGN and WRITE TO do not check the bounds behind a field symbol", [
    `ASSIGN <c>+12(1) TO <any>.`,
    `ASSIGN <c>(11) TO <any>.`,
    `ASSIGN <c>+12(1) TO <any> CASTING TYPE c.`,
    `ASSIGN <c>+12(1) TO <any> RANGE c10.`,
    `ASSIGN <c>(0) TO <any>.`,
    `ASSIGN <d>+8(1) TO <any>.`,
    `ASSIGN <x>+4(1) TO <any>.`,
    `ASSIGN <i>(4) TO <any>.`,
    `ASSIGN <any>+12(1) TO <any>.`,
    `WRITE 'A' TO <c>+12(1).`,
    `WRITE 'A' TO <c>(11) LEFT-JUSTIFIED.`,
    `WRITE 'A' TO <c>(0).`,
  ]);

  check("ASSIGN does not check the bounds behind a component of a field symbol", [
    ...["<s>-a", "<s>-z", "<s>-g-c", "<s>-c_x", "<line_s>-a", "<head>-a"].flatMap(c => [
      `ASSIGN ${c}(4) TO <any>.`, `ASSIGN ${c}(50) TO <any>.`, `ASSIGN ${c}+40(1) TO <any>.`, `ASSIGN ${c}+3(2) TO <any>.`,
      `ASSIGN ${c}+40 TO <any>.`, `ASSIGN ${c}(0) TO <any>.`, `ASSIGN ${c}+40(0) TO <any>.`, `ASSIGN ${c}+twelve(twelve) TO <any>.`,
      `ASSIGN ${c}+off(50) TO <any>.`, `ASSIGN ${c}+40(off) TO <any>.`, `ASSIGN ${c}+2(*) TO <any>.`, `ASSIGN ${c}(*) TO <any>.`,
      `ASSIGN ${c}+off(*) TO <any>.`]),
    `ASSIGN <s>-n+6(1) TO <any>.`,
    `ASSIGN <s>-d(9) TO <any>.`,
    `ASSIGN <s>-t+6(1) TO <any>.`,
    `ASSIGN <s>-x+4(1) TO <any>.`,
    `ASSIGN <s>-i(4) TO <any>.`,
    `ASSIGN <s>-u(8) TO <any>.`,
    `ASSIGN <s>-g+4(4) TO <any>.`,
    `ASSIGN <s>-void+4(1) TO <any>.`,
    `ASSIGN <s>-a+4(1) TO <any> RANGE s.`,
    `ASSIGN <s>-a+4(1) TO <any> RANGE <s>.`,
    `ASSIGN <s>-a+4(1) TO <any> CASTING TYPE c.`,
    `ASSIGN <gc>+4(*) TO <any>.`,
  ]);
  check("ASSIGN, nothing is left for the length *", [
    `ASSIGN <s>-a+4(*) TO <any>.`,
    `ASSIGN <s>-a+twelve(*) TO <any>.`,
    `ASSIGN <s>-d+8(*) TO <any>.`,
    `ASSIGN <s>-x+4(*) TO <any>.`,
    `ASSIGN <c>+10(*) TO <any>.`,
    `ASSIGN <d>+8(*) TO <any>.`,
  ], BOUNDS);
  check("ASSIGN, the bounds are checked where the memory area is not the one of a field symbol", [
    `ASSIGN s-a(5) TO <any>.`,
    `ASSIGN s-a+4(1) TO <any>.`,
    `ASSIGN head-a+4(1) TO <any>.`,
    `ASSIGN <refs>->a+4(1) TO <any>.`,
    `ASSIGN <s>-ref->a(5) TO <any>.`,
    `ASSIGN <s>-ref4->*(5) TO <any>.`,
  ], BOUNDS);
  check("ASSIGN, a structured component of a field symbol", [
    `ASSIGN <s>-g+8(1) TO <any>.`,
    `ASSIGN <s>-g(9) TO <any>.`,
    `ASSIGN <s>-g+4(5) TO <any>.`,
    `ASSIGN <s>-inc+8(1) TO <any>.`,
  ], /outside of the structure|exceeds the remaining length/);
  check("ASSIGN, a number or time stamp as a component of a field symbol", [
    `ASSIGN <s>-i+1(1) TO <any>.`,
    `ASSIGN <s>-p(6) TO <any>.`,
    `ASSIGN <s>-u+1(1) TO <any>.`,
  ], /does not permit substrings/);
  check("ASSIGN, a table expression has no offset or length", [
    `ASSIGN tab[ 1 ]-a(5) TO <any>.`,
    `ASSIGN <s>-tab[ 1 ]-a(5) TO <any>.`,
  ], /./);
  check("other operands check the bounds behind a component of a field symbol", [
    `str = <s>-a(5).`,
    `MOVE <s>-a(5) TO str.`,
    `WRITE <s>-a+4(1).`,
    `IF <s>-a(5) = 'A'. ENDIF.`,
    `lcl=>cseq( <s>-a(5) ).`,
    `<s>-a+4(1) = 'A'.`,
    `CLEAR <s>-a+4(1).`,
    `GET REFERENCE OF <s>-a(5) INTO ref.`,
    `ref = REF #( <s>-a(5) ).`,
    `ASSIGN COMPONENT <s>-a(5) OF STRUCTURE s TO <any>.`,
    `ASSIGN lcl=>get( <s>-a(5) )->* TO <any>.`,
  ], BOUNDS);

  check("inline declared, the length is not known", numbered([
    `ASSIGN <gc> TO FIELD-SYMBOL(<@>). str = <@>+100(1). <@>(50) = 'A'.`,
    `ASSIGN <gn> TO FIELD-SYMBOL(<@>). str = <@>+100(1).`,
    `ASSIGN <gx> TO FIELD-SYMBOL(<@>). xstr = <@>+100(1).`,
    `ASSIGN <gc> TO FIELD-SYMBOL(<@>). ASSIGN <@> TO FIELD-SYMBOL(<@_2>). str = <@_2>+100(1).`,
    `ASSIGN <cseq> TO FIELD-SYMBOL(<@>). str = <@>+100(1).`,
    `ASSIGN (str) TO FIELD-SYMBOL(<@>). str = <@>+100(1).`,
    `ASSIGN COMPONENT 1 OF STRUCTURE f TO FIELD-SYMBOL(<@>). str = <@>+100(1).`,
  ]));
  check("inline declared, inside of the field", numbered([
    `ASSIGN c10 TO FIELD-SYMBOL(<@>). str = <@>+9(1).`,
    `ASSIGN <c> TO FIELD-SYMBOL(<@>). str = <@>+9(1).`,
    `LOOP AT tab10 ASSIGNING FIELD-SYMBOL(<@>). str = <@>+9(1). ENDLOOP.`,
  ]));
  check("inline declared, outside of the field", numbered([
    `ASSIGN c10 TO FIELD-SYMBOL(<@>). str = <@>+10(1).`,
    `ASSIGN <c> TO FIELD-SYMBOL(<@>). str = <@>+10(1).`,
    `ASSIGN r10->* TO FIELD-SYMBOL(<@>). str = <@>+10(1).`,
    `ASSIGN tab10[ 1 ] TO FIELD-SYMBOL(<@>). str = <@>+10(1).`,
    `LOOP AT tab10 ASSIGNING FIELD-SYMBOL(<@>). str = <@>+10(1). ENDLOOP.`,
  ]), BOUNDS);

  check("inline declared from a field symbol without a length, fits every length", numbered([
    `ASSIGN <gc> TO FIELD-SYMBOL(<@>). r10 = REF #( <@> ).`,
    `ASSIGN <gc> TO FIELD-SYMBOL(<@>). GET REFERENCE OF <@> INTO r10.`,
    `ASSIGN <gc> TO FIELD-SYMBOL(<@>). ASSIGN <@> TO <c>.`,
    `ASSIGN <gx> TO FIELD-SYMBOL(<@>). ASSIGN <@> TO <x>.`,
    `ASSIGN <gn> TO FIELD-SYMBOL(<@>). ASSIGN <@> TO <n>.`,
    `ASSIGN <gc> TO FIELD-SYMBOL(<@>). lcl=>c3( <@>+0(3) ).`,
    `ASSIGN <gc> TO FIELD-SYMBOL(<@>) RANGE <gc>. ASSIGN <@> TO <c>.`,
    `ASSIGN <lgc> TO FIELD-SYMBOL(<@>). ASSIGN <@> TO <c>.`,
    `ASSIGN <gc> TO FIELD-SYMBOL(<@>). ASSIGN <@> TO FIELD-SYMBOL(<@_2>). r10 = REF #( <@_2> ).`,
    `IF i = 1. ASSIGN <gc> TO FIELD-SYMBOL(<@>). ENDIF. ASSIGN <@> TO <c>.`,
  ]));
  // the declaration itself is invalid too
  check("inline declared from a substring, does not fit another length", ["<gc>+0(1)", "<gc>(1)", "<lgc>+0(1)"].flatMap((c, i) => numbered([
    `ASSIGN ${c} TO FIELD-SYMBOL(<@>). lcl=>c3( <@> ).`,
    `ASSIGN ${c} TO FIELD-SYMBOL(<@>). r10 = REF #( <@> ).`,
    `ASSIGN ${c} TO FIELD-SYMBOL(<@>). GET REFERENCE OF <@> INTO r10.`,
    `ASSIGN ${c} TO FIELD-SYMBOL(<@>). ASSIGN <@> TO <c>.`,
    `ASSIGN ${c} TO FIELD-SYMBOL(<@>). str = <@>+1(1).`,
    `ASSIGN ${c} TO FIELD-SYMBOL(<@>). ASSIGN <@> TO FIELD-SYMBOL(<@_2>). ASSIGN <@_2> TO <c>.`,
  ]).map(s => s.replace(/<z/g, `<y${i}z`))), /./);

  const reads = (c: string) => [`f = ${c}.`, `MOVE ${c} TO f.`, `IF f = ${c}. ENDIF.`, `IF ${c} = f. ENDIF.`,
    `APPEND ${c} TO tab.`, `f = CONV #( ${c} ).`, `f = COND #( WHEN i = 1 THEN ${c} ).`];
  check("not longer than the character-like start of a structure",
        ["<c>+1(2)", "<c>+one(4)", "<c>+6", "<c>(4)", "<c>+off(2)", "<gc>+1(5)", "<f>-a+1(2)", "<r>->*+1(2)"].flatMap(reads));
  check("longer than the character-like start of a structure",
        ["<c>", "<c>+1(5)", "<c>+1", "<c>(*)", "<r>->*+1(5)"].flatMap(c => reads(c).slice(0, 5)), TYPES);

  check("the type of a declared data object is the one of the substring", numbered([
    `DATA(@) = <c>+1(2). str = @+1(1).`,
    `DATA(@) = <c>+off(2). str = @+1(1).`,
    `DATA(@) = <c>+1. str = @+8(1).`,
    `DATA(@) = <c>(*). str = @+9(1).`,
    `DATA(@) = <d>+1(2). str = @+1(1).`,
    `DATA(@) = <d>+0(8). str = |{ @ DATE = ISO }|.`,
    `DATA(@) = COND #( WHEN i = 1 THEN <c>+1(2) ). str = @+1(1).`,
  ]));
  check("outside of a data object declared from a substring", numbered([
    `DATA(@) = <c>+1(2). str = @+2(1).`,
    `DATA(@) = <c>+off(2). str = @+2(1).`,
    `DATA(@) = <c>+1. str = @+9(1).`,
    `DATA(@) = <c>(*). str = @+10(1).`,
    `DATA(@) = <d>+1(2). str = @+2(1).`,
    `DATA(@) = <x>+1(1). xstr = @+1(1).`,
    `DATA(@) = COND #( WHEN i = 1 THEN <c>+1(2) ). str = @+2(1).`,
  ]), BOUNDS);

  check("other operand positions", [
    `str = <c>+1(2) && <n>+1(2) && <d>+1(2).`,
    `CONCATENATE <c>+1(2) <n>+1(2) INTO <c>+1(2).`,
    `c10 = EXACT #( <c>+1(2) ).`,
    `<c>+1(2) = EXACT #( c10 ).`,
    `lcl=>c2( <c>+1(2) ).`,
    `lcl=>cseq( <c>+1(2) ).`,
    `i = <c>+1(2).`,
    `SPLIT str AT ',' INTO <c>+1(1) c10.`,
  ]);
  check("a parameter of another length", [`lcl=>c3( <c>+1(2) ).`], /not type compatible|not compatible/);
});
