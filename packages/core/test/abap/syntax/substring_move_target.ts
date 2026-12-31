import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";

// "f" starts with 4 characters, "h" with 1, followed by a number. Neither fits a longer character field
const DECLARATIONS = `REPORT zfoo.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, i TYPE i, END OF ty_f.
TYPES: BEGIN OF ty_h, a TYPE c LENGTH 1, i TYPE i, END OF ty_h.
TYPES: BEGIN OF ty_g, a TYPE c LENGTH 4, b TYPE c LENGTH 4, END OF ty_g.
TYPES: BEGIN OF ty_deep, a TYPE c LENGTH 4, s TYPE string, END OF ty_deep.
TYPES: BEGIN OF ty_number, i TYPE i, a TYPE c LENGTH 4, END OF ty_number.
TYPES: BEGIN OF ty_s, k TYPE i, c TYPE c LENGTH 8, END OF ty_s.
TYPES: BEGIN OF ty_void, a TYPE c LENGTH 4, v TYPE cl_void=>ty, END OF ty_void.
TYPES ty_c8 TYPE c LENGTH 8.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(r) TYPE ty_f.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
DATA: f TYPE ty_f, h TYPE ty_h, g TYPE ty_g, deep TYPE ty_deep, number TYPE ty_number.
DATA: s TYPE ty_s, voided TYPE ty_void, void TYPE cl_void=>ty.
DATA: i TYPE i, p TYPE p LENGTH 8, str TYPE string, xstr TYPE xstring, x2 TYPE x LENGTH 2, x8 TYPE x LENGTH 8, u TYPE utclong.
DATA: n8 TYPE n LENGTH 8, dat TYPE d, tim TYPE t, dref TYPE REF TO data, oref TYPE REF TO lcl, off TYPE i.
DATA: c2 TYPE c LENGTH 2, c4 TYPE c LENGTH 4, c8 TYPE ty_c8, other TYPE ty_c8, r8 TYPE REF TO ty_c8.
DATA: tab TYPE STANDARD TABLE OF ty_f WITH EMPTY KEY, tab_h TYPE STANDARD TABLE OF ty_h WITH EMPTY KEY.
CONSTANTS two TYPE i VALUE 2.
FIELD-SYMBOLS: <c> TYPE c, <any> TYPE any.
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

function check(title: string, statements: readonly string[], valid: boolean) {
  it(title, () => {
    const wrong = run(statements)
      .map((messages, index) => ({statement: statements[index], messages}))
      .filter(({messages}) => valid ? messages.length > 0
        : messages.length !== 1 || !/not type compatible|not compatible|Incompatible types/.test(messages[0]));
    expect(wrong).to.deep.equal([]);
  });
}

// substrings of at most 4 characters, and longer ones
const SHORT = ["c8+1(2)", "c8+1(two)", "c8+1(4)", "c8+4", "c8(2)", "c8+off(2)", "c8+5(*)", "s-c+1(2)", "r8->*+1(2)", "sy-msgv1+1(2)"];
const LONG = ["c8", "c8+1(5)", "c8+1", "c8(5)", "c8+off(5)", "c8+1(*)", "c8(*)", "s-c+1(5)", "r8->*+1(5)", "sy-msgv1+1(5)"];
const NOT_C = ["n8+1(2)", "dat+4(2)", "tim(2)", "x8+1(2)"];

const STRUCTURES = ["f", "lcl=>get( )", "VALUE ty_f( a = 'A' )", "CONV #( f )", "tab[ 1 ]", "( f )"];

describe("check_syntax, the type of a substring as a target", () => {

  check("not longer than the character-like start of the structure",
        SHORT.flatMap(t => STRUCTURES.map(s => `${t} = ${s}.`)), true);
  check("longer than the character-like start of the structure",
        LONG.flatMap(t => STRUCTURES.map(s => `${t} = ${s}.`)), false);
  check("only a field of type c fits the start of a structure",
        NOT_C.flatMap(t => STRUCTURES.map(s => `${t} = ${s}.`)), false);

  check("structures that do not fit any of the substrings",
        [...SHORT, ...LONG].filter(t => t !== "c8+4" && t !== "c8+off(2)")
          .flatMap(t => ["h", "deep", "number", "CONV #( h )"].map(s => `${t} = ${s}.`)), false);
  check("references and tables",
        ["c8+1(2)", "c8+1(5)"].flatMap(t => ["dref", "oref", "tab"].map(s => `${t} = ${s}.`)), false);

  check("other sources",
        [...SHORT, ...LONG, ...NOT_C.slice(0, 3)].flatMap(t => [
          "c8", "c2", "i", "p", "str", "x2", "n8", "'ABC'", "g", "other+1(2)", "other(off)", "voided", "void", "<c>", "<any>",
          "VALUE #( )", "CONV #( other )", "COND #( WHEN i = 1 THEN other )"].map(s => `${t} = ${s}.`)), true);
  check("other sources, only type c",
        ["c8+1(2)", "c8+1(5)"].flatMap(t => ["xstr", "u", "xsdbool( i = 1 )", "boolc( i = 1 )", "i + 1", "|A|", "CONV #( i )",
          "COND #( WHEN i = 1 THEN f(2) )"].map(s => `${t} = ${s}.`)), true);
  check("field symbols of a generic type and void targets",
        ["<c>+1(2)", "<c>+1(5)", "<any>+1(2)", "void+1(2)", "void-a+1(5)"].map(t => `${t} = f.`), true);

  check("EXACT takes the length of the substring",
        ["c8+1(2) = EXACT #( c2 ).", "c8(4) = EXACT #( c4 ).", "c8+4 = EXACT #( c4 ).", "c8(off) = EXACT #( c4 ).",
          "x8(2) = EXACT #( x2 )."], true);

  check("other statements with a substring that fits", [
    "MOVE f TO c8+1(2).",
    "READ TABLE tab INTO c8+1(2) INDEX 1.",
    "READ TABLE tab INDEX 1 INTO c8+off(4).",
    "LOOP AT tab INTO c8+1(2). ENDLOOP.",
    "CALL METHOD lcl=>get RECEIVING r = c8+1(2).",
    "lcl=>get( RECEIVING r = c8+1(2) ).",
    "CLEAR c8+1(2).",
    "CLEAR c8+1(2) WITH 'A'.",
    "CONCATENATE c2 c4 INTO c8+1(2).",
    "CONCATENATE c2 c4 INTO dat+4(2).",
    "SPLIT str AT ` ` INTO c8+1(2) n8+1(2).",
    "WRITE i TO c8+1(2).",
    "WRITE i TO dat+4(2).",
    "c8+1(2) += 1.",
    "dat+4(2) += 1.",
    "c8+1(2) &&= c2.",
    "ADD 1 TO dat+4(2).",
    "SHIFT dat+4(2) LEFT.",
    "TRANSLATE c8+1(2) TO UPPER CASE.",
    "CONDENSE c8+1(2).",
    "OVERLAY tim(2) WITH c4.",
    "REPLACE 'A' IN tim(2) WITH 'B'.",
    "GET TIME FIELD tim(2).",
  ], true);
  check("other statements with a substring that does not fit", [
    "MOVE f TO c8+1(5).",
    "READ TABLE tab INTO c8+1(5) INDEX 1.",
    "READ TABLE tab_h INTO c8+1(2) INDEX 1.",
    "CALL METHOD lcl=>get RECEIVING r = c8+1(5).",
    "lcl=>get( RECEIVING r = c8+1(5) ).",
  ], false);

  check("assignment chains", [
    "c4 = c8+1(2) = f.",
    "c8+1(2) = c4 = f.",
    "f = c8+1(2) = f.",
    "c8+1(2) = f = c4.",
    "c8+1(2) = other+1(4) = f.",
    "c8 = other+1(4) = f.",
    "n8+1(2) = c8+1(2) = f.",
  ], true);
  check("assignment chains with a step that does not fit", [
    "c4 = c8+1(5) = f.",
    "f = c8+1(5) = c4.",
    "c8+1(5) = f = c4.",
    "c8+1(2) = other+1(5) = f.",
  ], false);

});
