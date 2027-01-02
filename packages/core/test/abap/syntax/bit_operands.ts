import {expect} from "chai";
import {runProgram} from "./syntax";

const declarations = `
TYPES: BEGIN OF ty_bytes,
         a TYPE x LENGTH 4,
         b TYPE x LENGTH 4,
       END OF ty_bytes.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA ref TYPE REF TO data.
    CLASS-METHODS hex RETURNING VALUE(r) TYPE xstring.
    CLASS-METHODS data RETURNING VALUE(r) TYPE REF TO data.
    CLASS-METHODS get RETURNING VALUE(r) TYPE REF TO lcl.
    CLASS-METHODS take IMPORTING i TYPE xstring.
    CLASS-METHODS change CHANGING c TYPE xstring.
    CLASS-METHODS change_string CHANGING c TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD hex.
  ENDMETHOD.
  METHOD data.
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
  METHOD take.
  ENDMETHOD.
  METHOD change.
  ENDMETHOD.
  METHOD change_string.
  ENDMETHOD.
ENDCLASS.
DATA c TYPE c LENGTH 4.
DATA s TYPE string.
DATA n TYPE n LENGTH 4.
DATA d TYPE d.
DATA i TYPE i.
DATA f TYPE f.
DATA u TYPE utclong.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
DATA ref TYPE REF TO xstring.
DATA dref TYPE REF TO data.
DATA bytes TYPE ty_bytes.
DATA tab TYPE STANDARD TABLE OF xstring WITH DEFAULT KEY.
DATA refs TYPE STANDARD TABLE OF REF TO data WITH DEFAULT KEY.
DATA head TYPE STANDARD TABLE OF xstring WITH HEADER LINE.
DATA heads TYPE STANDARD TABLE OF ty_bytes WITH HEADER LINE.
DATA numbers TYPE STANDARD TABLE OF i WITH HEADER LINE.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <xsequence> TYPE xsequence.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <csequence> TYPE csequence.
FIELD-SYMBOLS <numeric> TYPE numeric.
FIELD-SYMBOLS <itab> TYPE INDEX TABLE.
`;

const MESSAGE = "Operator only valid for XSTRING or HEX";

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

describe("syntax.ts, the operands of BIT-AND, BIT-OR and BIT-XOR", () => {
  const valid = ["x", "xs", "x+1(2)", "bytes-a", "ref->*", "tab[ 1 ]", "lcl=>hex( )", "<x>", "<xsequence>",
    "<any>", "<data>", "<simple>", "dref->*", "lcl=>ref->*", "<any>+0(1)", "head", "heads-a", "( <any> )", "( x BIT-OR <any> )",
    "BIT-NOT <any>", "BIT-NOT head", "CONV xstring( <any> )"];
  for (const operand of valid) {
    it(`ok, ${operand}`, () => {
      expect(messages(`x = x BIT-AND ${operand}.`)).to.deep.equal([]);
      expect(messages(`x = ${operand} BIT-AND x.`)).to.deep.equal([]);
      expect(messages(`x = ${operand} BIT-OR ${operand}.`)).to.deep.equal([]);
      expect(messages(`x = x BIT-XOR ${operand} BIT-AND xs.`)).to.deep.equal([]);
    });
  }

  const invalid = ["c", "s", "n", "d", "i", "f", "bytes", "tab", "head[]", "numbers", "heads",
    "<clike>", "<csequence>", "<numeric>", "<itab>", "'AB'", "1", "( i )",
    // the type is generic, and the operand is not a data object
    "<itab>[ 1 ]", "refs[ 1 ]->*", "CAST data( dref )->*", "( CAST data( dref )->* )", "lcl=>data( )->*", "lcl=>get( )->ref->*"];
  for (const operand of invalid) {
    it(`error, ${operand}`, () => {
      expect(messages(`x = <any> BIT-AND ${operand}.`)).to.deep.equal([MESSAGE]);
      expect(messages(`x = ${operand} BIT-AND <any>.`)).to.deep.equal([MESSAGE]);
      expect(messages(`x = <any> BIT-OR <simple> BIT-XOR ${operand}.`)).to.deep.equal([MESSAGE]);
    });
  }

  for (const operand of ["u", "ref", "dref", "refs[ 1 ]"]) {
    it(`error, reported once, ${operand}`, () => {
      expect(messages(`x = <any> BIT-AND ${operand}.`).length).to.equal(1);
      expect(messages(`x = ${operand} BIT-AND <any>.`).length).to.equal(1);
    });
  }

  const positions = [
    "xs = $.",
    "<any> = $.",
    "s = $.",
    "COMPUTE x = $.",
    "IF $ = x.\nENDIF.",
    "IF x <> $.\nENDIF.",
    "IF $ O x.\nENDIF.",
    "lcl=>take( $ ).",
    "x = CONV #( $ ).",
    "x = EXACT #( $ ).",
    "s = |{ $ }|.",
    "APPEND $ TO tab.",
    "tab = VALUE #( ( $ ) ).",
  ];
  for (const position of positions) {
    it(`ok, ${position}`, () => {
      for (const expression of ["x BIT-AND <any>", "<simple> BIT-AND x", "x BIT-AND dref->*", "x BIT-AND head"]) {
        expect(messages(position.replace("$", expression))).to.deep.equal([]);
      }
    });
  }

  for (const expression of ["x BIT-AND <any>", "<any> BIT-AND x", "<data> BIT-OR <simple>", "x BIT-XOR dref->*", "x BIT-AND head",
    "head BIT-AND head", "x BIT-AND ( x BIT-OR <any> )"]) {
    it(`the result is an xstring, ${expression}`, () => {
      expect(messages(`DATA(r) = ${expression}.\nlcl=>change( CHANGING c = r ).`)).to.deep.equal([]);
      expect(messages(`DATA(r) = COND #( WHEN i = 1 THEN ${expression} ).\nlcl=>change( CHANGING c = r ).`)).to.deep.equal([]);
      expect(messages(`DATA(r) = ${expression}.\nlcl=>change_string( CHANGING c = r ).`).length).to.equal(1);
    });
  }

  it("error, mixed with an arithmetic calculation", () => {
    expect(messages("x = <any> BIT-AND x + 1."))
      .to.deep.equal(["Bit operations cannot be combined with an arithmetic calculation"]);
  });
});
