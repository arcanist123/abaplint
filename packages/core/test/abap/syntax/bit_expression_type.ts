import {expect} from "chai";
import {runProgram} from "./syntax";

const declarations = `
TYPES ty_x2 TYPE x LENGTH 2.
TYPES ty_x4 TYPE x LENGTH 4.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES: BEGIN OF ty_bytes,
         a TYPE ty_x4,
         b TYPE xstring,
       END OF ty_bytes.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS x2 IMPORTING i TYPE ty_x2.
    CLASS-METHODS x4 IMPORTING i TYPE ty_x4.
    CLASS-METHODS x4_value IMPORTING VALUE(i) TYPE ty_x4.
    CLASS-METHODS xs IMPORTING i TYPE xstring RETURNING VALUE(r) TYPE xstring.
    CLASS-METHODS x IMPORTING i TYPE x.
    CLASS-METHODS xsequence IMPORTING i TYPE xsequence.
    CLASS-METHODS any IMPORTING i TYPE any.
    CLASS-METHODS data IMPORTING i TYPE data.
    CLASS-METHODS simple IMPORTING i TYPE simple.
    CLASS-METHODS clike IMPORTING i TYPE clike.
    CLASS-METHODS csequence IMPORTING i TYPE csequence.
    CLASS-METHODS string IMPORTING i TYPE string.
    CLASS-METHODS c4 IMPORTING i TYPE ty_c4.
    CLASS-METHODS int IMPORTING i TYPE i.
    CLASS-METHODS float IMPORTING i TYPE f.
    CLASS-METHODS numeric IMPORTING i TYPE numeric.
    CLASS-METHODS bytes IMPORTING i TYPE ty_bytes.
    CLASS-METHODS get IMPORTING i TYPE i OPTIONAL RETURNING VALUE(r) TYPE ty_x4.
    CLASS-METHODS x4_result IMPORTING i TYPE ty_x4 RETURNING VALUE(r) TYPE xstring.
    CLASS-METHODS change_x4 CHANGING c TYPE ty_x4.
    CLASS-METHODS change_xs CHANGING c TYPE xstring.
    CLASS-METHODS change_string CHANGING c TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
${["x2", "x4", "x4_value", "xs", "x", "xsequence", "any", "data", "simple", "clike", "csequence", "string", "c4", "int",
    "float", "numeric", "bytes", "get", "x4_result", "change_x4", "change_xs", "change_string"]
    .map(m => `  METHOD ${m}.\n  ENDMETHOD.`).join("\n")}
ENDCLASS.
DATA x2 TYPE x LENGTH 2.
DATA x TYPE ty_x4.
DATA xs TYPE xstring.
DATA i TYPE i.
DATA c TYPE c LENGTH 4.
DATA s TYPE string.
DATA bytes TYPE ty_bytes.
DATA strings TYPE STANDARD TABLE OF xstring WITH DEFAULT KEY.
DATA fixed TYPE STANDARD TABLE OF ty_x4 WITH DEFAULT KEY.
FIELD-SYMBOLS <any> TYPE any.
`;

const run = (code: string) => runProgram(declarations + "START-OF-SELECTION.\n" + code)
  .map(i => i.getMessage());

const expressions = [
  "x BIT-AND x",
  "x2 BIT-OR x",
  "xs BIT-XOR x",
  "x BIT-AND xs BIT-AND x2",
  "x BIT-AND ( x2 BIT-OR x )",
  "( x BIT-AND x )",
  "BIT-NOT x",
  "( BIT-NOT x )",
  "BIT-NOT xs",
  "BIT-NOT <any>",
  "x BIT-AND <any>",
  "BIT-NOT CONV ty_x4( x2 )",
  "lcl=>get( ) BIT-AND x",
  "bit-set( 3 )",
  "BIT-NOT bit-set( 3 )",
  "bit-set( 3 ) BIT-AND x",
  "boolx( bool = i = 1 bit = 3 )",
];

// every expression in place of $
function valid(template: string): void {
  it(template, () => {
    for (const e of expressions) {
      expect(run(template.replace(/\$/g, e)), e).to.deep.equal([]);
    }
  });
}

function invalid(template: string): void {
  it(template + " is refused", () => {
    for (const e of expressions) {
      expect(run(template.replace(/\$/g, e)), e).to.not.deep.equal([]);
    }
  });
}

describe("syntax.ts, the type of a bit expression", () => {
  // the type is shown by the CHANGING parameters the variable fits
  for (const inline of [
    "DATA(res) = $.",
    "DATA(res) = COND #( WHEN i = 1 THEN $ ).",
    "DATA(res) = SWITCH #( i WHEN 1 THEN $ ).",
    "DATA(res) = xs BIT-AND ( $ ).",
  ]) {
    valid(inline + "\nlcl=>change_xs( CHANGING c = res ).");
    invalid(inline + "\nlcl=>change_x4( CHANGING c = res ).");
    invalid(inline + "\nlcl=>change_string( CHANGING c = res ).");
  }

  for (const method of ["x2", "x4", "x4_value", "xs", "x", "xsequence", "any", "data", "simple"]) {
    valid(`lcl=>${method}( $ ).`);
  }
  for (const method of ["clike", "csequence", "string", "c4", "int", "float", "numeric", "bytes"]) {
    invalid(`lcl=>${method}( $ ).`);
  }

  for (const code of [
    "xs = CONV xstring( LET z = $ IN lcl=>xs( z ) ).",
    "xs = REDUCE xstring( INIT z = $ FOR k = 1 UNTIL k > 3 NEXT z = lcl=>xs( z ) ).",
    "x = $.",
    "x2 = $.",
    "xs = $.",
    "c = $.",
    "s = $.",
    "s = |{ $ }|.",
    "<any> = $.",
    "x = CONV #( $ ).",
    "x = COND #( WHEN i = 1 THEN $ ).",
    "bytes = VALUE #( a = $ b = $ ).",
    "strings = VALUE #( ( $ ) ).",
    "fixed = VALUE #( ( $ ) ).",
    "APPEND $ TO strings.",
    "APPEND $ TO fixed.",
    "INSERT $ INTO TABLE strings.",
    "INSERT $ INTO TABLE fixed.",
    "IF $ = x OR $ <> xs OR x O $.\nENDIF.",
    "READ TABLE fixed WITH KEY table_line = $ TRANSPORTING NO FIELDS.",
  ]) {
    valid(code);
  }

  for (const code of [
    "i = $.",
    "IF $ = i.\nENDIF.",
    "IF i = $.\nENDIF.",
    "s = to_upper( $ ).",
    "xs = CONV xstring( LET z = $ IN lcl=>x4_result( z ) ).",
  ]) {
    invalid(code);
  }

  // a field or the result of a method of type x counts as a number, also with a calculation as its argument
  for (const code of [
    `i = x.`,
    `i = lcl=>get( i + 1 ).`,
    `IF lcl=>get( i + 1 ) = i OR i = lcl=>get( ).\nENDIF.`,
    `DATA(res) = x.\nlcl=>change_x4( CHANGING c = res ).`,
  ]) {
    it(code, () => {
      expect(run(code)).to.deep.equal([]);
    });
  }

  it("the operand of BIT-AND is not known, only one issue", () => {
    expect(run("DATA(res) = unknown BIT-AND x.").length).to.equal(1);
  });

  it("a field of type xstring does not fit a parameter of type x LENGTH 4", () => {
    expect(run("lcl=>x4( xs ).").length).to.equal(1);
  });
});
