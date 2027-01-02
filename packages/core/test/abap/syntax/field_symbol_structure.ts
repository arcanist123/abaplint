import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty_s, k TYPE c LENGTH 4, m TYPE c LENGTH 4, END OF ty_s.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA cs TYPE ty_s.
    DATA is TYPE ty_s.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA s TYPE ty_s.
DATA: BEGIN OF a,
        x TYPE c LENGTH 20,
        s TYPE ty_s,
        BEGIN OF u,
          t TYPE ty_s,
        END OF u,
      END OF a.
DATA: BEGIN OF d-e, k TYPE c LENGTH 4, m TYPE c LENGTH 4, END OF d-e.
DATA: BEGIN OF mixed, k TYPE c LENGTH 4, i TYPE i, END OF mixed.
DATA: BEGIN OF long, k TYPE c LENGTH 4, i TYPE i, m TYPE c LENGTH 4, END OF long.
DATA: BEGIN OF text, t TYPE c LENGTH 50, END OF text.
DATA c TYPE c LENGTH 200.
DATA num TYPE n LENGTH 20.
DATA int TYPE i.
DATA hex TYPE x LENGTH 20.
DATA off TYPE i.
DATA head TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY WITH HEADER LINE.
DATA tab TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY.
DATA texts LIKE STANDARD TABLE OF text WITH DEFAULT KEY.
DATA ref TYPE REF TO ty_s.
DATA obj TYPE REF TO lcl.
FIELD-SYMBOLS <g> TYPE ty_s.
FIELD-SYMBOLS <h> LIKE a.
FIELD-SYMBOLS <any> TYPE any.
`;

function messages(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

describe("syntax, FIELD-SYMBOLS STRUCTURE, the data object behind DEFAULT", () => {
  for (const dobj of ["s", "a-s", "a-u-t", "a-x", "d-e", "<g>", "<h>-s", "<any>", "head", "ref->*", "obj->is", "lcl=>cs", "c+2(8)",
    "c+off(8)", "a-x+2(8)", "<any>(8)", "'ABCDEFGH'", "'ABCD' & 'EFGH'", "'ABCDEFGH'(001)", "text-001", "sy-uname", "!s", "!a-s"]) {
    it("ok, " + dobj, () => {
      expect(messages(`FIELD-SYMBOLS <f> STRUCTURE s DEFAULT ${dobj}.\n<f>-k = 'A'.`)).to.deep.equal([]);
    });
  }

  it("ok, chained", () => {
    expect(messages(`FIELD-SYMBOLS: <f> STRUCTURE s DEFAULT a-s, <i> STRUCTURE s DEFAULT a-u-t.
<f>-k = 'A'.
<i>-k = 'A'.`)).to.deep.equal([]);
  });

  it("ok, in a macro", () => {
    expect(messages(`DEFINE declare.
  FIELD-SYMBOLS <&1> STRUCTURE &2 DEFAULT &3.
END-OF-DEFINITION.
declare f s a-s.
<f>-k = 'A'.`)).to.deep.equal([]);
  });

  for (const [dobj, message] of [
    ["nope", `"nope" not found, findTop`],
    ["a-nope", `Component "nope" not found in structure`],
    ["12345678", `FIELD-SYMBOLS, "12345678" is not possible behind DEFAULT`],
    ["tab[ 1 ]", `FIELD-SYMBOLS, "tab[ 1 ]" is not possible behind DEFAULT`],
    ["tab[]", `FIELD-SYMBOLS, "tab[]" is not possible behind DEFAULT`],
  ]) {
    it("error, " + dobj, () => {
      expect(messages(`FIELD-SYMBOLS <f> STRUCTURE s DEFAULT ${dobj}.`)).to.deep.equal([message]);
    });
  }
});
