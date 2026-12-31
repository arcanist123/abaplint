import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";
import {Assign} from "../../../src/abap/2_statements/statements";
import {statementType} from "../_utils";
import {runMulti} from "./syntax";

const DECLARATIONS = `REPORT zfoo.
TYPES: ty_c1 TYPE c LENGTH 1, ty_c4 TYPE c LENGTH 4, ty_c5 TYPE c LENGTH 5, ty_n1 TYPE n LENGTH 1, ty_n4 TYPE n LENGTH 4.
TYPES: ty_x1 TYPE x LENGTH 1, ty_x2 TYPE x LENGTH 2, ty_x3 TYPE x LENGTH 3, ty_x4 TYPE x LENGTH 4, ty_p5 TYPE p LENGTH 5.
TYPES: BEGIN OF ty_g, c TYPE c LENGTH 4, d TYPE d, END OF ty_g.
TYPES: BEGIN OF ty_2, c TYPE c LENGTH 1, d TYPE c LENGTH 1, END OF ty_2.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, b TYPE c LENGTH 4, g TYPE ty_g, i TYPE i, x TYPE x LENGTH 4, r TYPE REF TO ty_g, END OF ty_f.
TYPES ty_t TYPE STANDARD TABLE OF ty_g WITH DEFAULT KEY.
CONSTANTS: one TYPE i VALUE 1, four TYPE i VALUE 4, five TYPE i VALUE 5, zero TYPE i VALUE 0.
DATA: f TYPE ty_f, c10 TYPE c LENGTH 10, off TYPE i, name TYPE string, ref TYPE REF TO ty_f, v4 TYPE ty_c4.
FIELD-SYMBOLS: <any> TYPE any, <c> TYPE c, <cl> TYPE clike, <c1> TYPE ty_c1, <c4> TYPE ty_c4, <c5> TYPE ty_c5, <n> TYPE n.
FIELD-SYMBOLS: <n1> TYPE ty_n1, <x1> TYPE ty_x1, <x2> TYPE ty_x2, <x3> TYPE ty_x3, <d> TYPE d, <s> TYPE string, <i> TYPE i.
FIELD-SYMBOLS: <g> TYPE ty_g, <r> TYPE REF TO data, <t> TYPE ty_t, <data> TYPE data, <si> TYPE simple, <x> TYPE x.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS k4 TYPE i VALUE 4.
    DATA: at TYPE ty_f, hidden TYPE ty_c4.
    CLASS-DATA sat TYPE ty_c4.
    METHODS run
      IMPORTING p TYPE ty_f c TYPE ty_c4 n TYPE ty_n4 d TYPE d t TYPE t x TYPE ty_x4 i TYPE i p5 TYPE ty_p5 u TYPE utclong
        g TYPE ty_g r TYPE REF TO ty_f tab TYPE ty_t o TYPE REF TO lcl gc TYPE c cs TYPE csequence an TYPE any hidden TYPE ty_c4
        VALUE(v) TYPE ty_f VALUE(vc) TYPE ty_c4
      EXPORTING e TYPE ty_f ec TYPE ty_c4 VALUE(ev) TYPE ty_c4
      CHANGING h TYPE ty_f hc TYPE ty_c4 VALUE(hv) TYPE ty_c4.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA local TYPE ty_f.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

function messages(abap: string): {row: number, message: string}[] {
  return new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse().findIssues()
    .filter(i => ["parser_error", "check_syntax", "unknown_types"].includes(i.getKey()))
    .map(i => ({row: i.getStart().getRow(), message: i.getMessage()}));
}

/** all the statements are in one method, each of them has no finding, or one that matches */
function check(title: string, statements: readonly string[], expected?: RegExp) {
  it(title, () => {
    const found = messages(DECLARATIONS + statements.join("\n") + "\n  ENDMETHOD.\nENDCLASS.");
    const wrong = statements.map((statement, index) =>
      ({statement, found: found.filter(m => m.row === FIRST_ROW + index).map(m => m.message)}))
      .filter(s => expected === undefined ? s.found.length > 0 : s.found.length !== 1 || !expected.test(s.found[0]));
    expect(wrong).to.deep.equal([]);
    expect(found.length).to.equal(expected === undefined ? 0 : statements.length);
  });
}

const BOUNDS = /^(Offset \d+ is outside|Length \d+ exceeds)/;
const TYPING = /does not fit the (type|typing)/;

statementType([
  `ASSIGN p-a+4(1) TO <any>.`,
  `ASSIGN p-a(5) TO <any> CASTING TYPE c.`,
], "ASSIGN with an offset or length of a parameter", Assign);

describe("check_syntax, ASSIGN with an offset or length of a formal parameter", () => {

  check("outside of the field, each kind of parameter of a method", [
    `ASSIGN p-a+4(1) TO <any>.`,
    `ASSIGN p-a(5) TO <any>.`,
    `ASSIGN P-A+4(1) TO <any>.`,
    `ASSIGN c+4(1) TO <any>.`,
    `ASSIGN c(5) TO <any>.`,
    `ASSIGN v-a+4(1) TO <any>.`,
    `ASSIGN vc(5) TO <any>.`,
    `ASSIGN e-a+4(1) TO <any>.`,
    `ASSIGN ec+4(1) TO <any>.`,
    `ASSIGN ev(5) TO <any>.`,
    `ASSIGN h-a+4(1) TO <any>.`,
    `ASSIGN hc(5) TO <any>.`,
    `ASSIGN hv+4(1) TO <any>.`,
    `ASSIGN hidden+4(1) TO <any>.`,
  ]);

  check("types and nested components", [
    `ASSIGN n+4(1) TO <any>.`,
    `ASSIGN d+8(1) TO <any>.`,
    `ASSIGN d(9) TO <any>.`,
    `ASSIGN t(7) TO <any>.`,
    `ASSIGN x+4(1) TO <any>.`,
    `ASSIGN p-x(5) TO <any>.`,
    `ASSIGN p-g-c+4(1) TO <any>.`,
    `ASSIGN p-g-d+8(1) TO <any>.`,
    `ASSIGN gc+4(1) TO <any>.`,
    `ASSIGN cs+4(1) TO <any>.`,
    `ASSIGN an+4(1) TO <any>.`,
  ]);

  check("forms of the offset and length", [
    `ASSIGN c+4(5) TO <any>.`,
    `ASSIGN c+400(1) TO <any>.`,
    `ASSIGN c(0) TO <any>.`,
    `ASSIGN c+4(0) TO <any>.`,
    `ASSIGN c+9(0) TO <any>.`,
    `ASSIGN c+four(1) TO <any>.`,
    `ASSIGN c+lcl=>k4(1) TO <any>.`,
    `ASSIGN c(five) TO <any>.`,
    `ASSIGN c+off(5) TO <any>.`,
    `ASSIGN c+4(off) TO <any>.`,
    `ASSIGN c+2(*) TO <any>.`,
    `ASSIGN c(*) TO <any>.`,
  ]);

  check("the typing of the field symbol fits", [
    `ASSIGN c+4(1) TO <c>.`,
    `ASSIGN c+4(0) TO <c>.`,
    `ASSIGN c+4(1) TO <cl>.`,
    `ASSIGN c+4(1) TO <x>.`,
    `ASSIGN c+4(1) TO <data>.`,
    `ASSIGN c+4(1) TO <c1>.`,
    `ASSIGN c+4(one) TO <c1>.`,
    `ASSIGN c+4(4) TO <c4>.`,
    `ASSIGN c+4(off) TO <c4>.`,
    `ASSIGN c(5) TO <c5>.`,
    `ASSIGN c+4(5) TO <c5>.`,
    `ASSIGN n+4(1) TO <n1>.`,
    `ASSIGN n+4(1) TO <n>.`,
    `ASSIGN d+8(1) TO <n1>.`,
    `ASSIGN d+8(8) TO <d>.`,
    `ASSIGN x+4(1) TO <x1>.`,
  ]);

  check("the typing of the field symbol does not fit", [
    `ASSIGN c+4(1) TO <c4>.`,
    `ASSIGN c+4(one) TO <c4>.`,
    `ASSIGN c(5) TO <c4>.`,
    `ASSIGN c+4(0) TO <c4>.`,
    `ASSIGN c+4(0) TO <c1>.`,
    `ASSIGN c+4(zero) TO <c1>.`,
    `ASSIGN c+4(1) TO <n1>.`,
    `ASSIGN c+4(1) TO <s>.`,
    `ASSIGN c+4(1) TO <g>.`,
    `ASSIGN c+4(1) TO <i>.`,
    `ASSIGN c+4(1) TO <r>.`,
    `ASSIGN c+4(1) TO <t>.`,
    `ASSIGN c+4(8) TO <d>.`,
    `ASSIGN n+4(1) TO <c1>.`,
    `ASSIGN d+8(1) TO <c1>.`,
    `ASSIGN x+4(1) TO <c1>.`,
  ], TYPING);

  check("CASTING", [
    `ASSIGN p-a+4(1) TO <any> CASTING TYPE c.`,
    `ASSIGN p-a+4(1) TO <any> CASTING TYPE (name).`,
    `ASSIGN p-a(5) TO <any> CASTING LIKE f-a.`,
    `ASSIGN p-a(5) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE x.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE ty_c1.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE ty_x2.`,
    `ASSIGN c+4(8) TO <any> CASTING TYPE p.`,
    `ASSIGN c+4(2) TO <any> CASTING TYPE ty_2.`,
    `ASSIGN c+4(0) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+4(one) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+4(4) TO <any> CASTING LIKE c.`,
    `ASSIGN x+4(4) TO <any> CASTING TYPE i.`,
    `ASSIGN d+8(4) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+4(1) TO <any> TYPE 'C'.`,
    `ASSIGN c+4(1) TO <c> CASTING.`,
    `ASSIGN x+4(1) TO <x> CASTING.`,
    `ASSIGN x+4(2) TO <c> CASTING.`,
    `ASSIGN x+4(2) TO <any> CASTING TYPE c.`,
    `ASSIGN x+4(one) TO <any> CASTING TYPE c.`,
    `ASSIGN c+4(1) TO <c1> CASTING.`,
    `ASSIGN c+4(1) TO <x2> CASTING.`,
    `ASSIGN c+4(2) TO <i> CASTING.`,
    `ASSIGN c+4(5) TO <c4> CASTING.`,
    `ASSIGN c+4(0) TO <c1> CASTING.`,
  ]);

  check("CASTING with a type that is generic, deep or too long", [
    `ASSIGN c+4(1) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+4(1) TO <any> CASTING LIKE v4.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE ty_x3.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE i.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE d.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE ty_2.`,
    `ASSIGN c+4(1) TO <any> CASTING LIKE p-g.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE string.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE ty_t.`,
    `ASSIGN x+4(1) TO <any> CASTING TYPE ty_x2.`,
    `ASSIGN d+8(1) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+4(5) TO <any> CASTING TYPE ty_c5.`,
    `ASSIGN c(five) TO <any> CASTING TYPE ty_c5.`,
    `ASSIGN c+4(one) TO <any> CASTING TYPE ty_c5.`,
    `ASSIGN c+4(0) TO <any> CASTING TYPE ty_g.`,
    `ASSIGN p-g-c+4(8) TO <any> CASTING TYPE ty_g.`,
    `ASSIGN c+4(1) TO <c4> CASTING.`,
    `ASSIGN c+4(1) TO <x3> CASTING.`,
    `ASSIGN c+4(1) TO <i> CASTING.`,
    `ASSIGN c+4(8) TO <g> CASTING.`,
    `ASSIGN c+4(4) TO <s> CASTING.`,
    `ASSIGN c+4(1) TO <any> CASTING.`,
    `ASSIGN c+4(1) TO <data> CASTING.`,
    `ASSIGN c+4(1) TO <cl> CASTING.`,
    `ASSIGN c+4(1) TO <si> CASTING.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE any.`,
    `ASSIGN c+4(1) TO <any> CASTING TYPE clike.`,
    `ASSIGN x+4(1) TO <any> CASTING TYPE c.`,
    `ASSIGN x+4(3) TO <any> CASTING TYPE n.`,
    `ASSIGN x+4(1) TO <c> CASTING.`,
    `ASSIGN x+4(1) TO <n> CASTING.`,
  ], /does not fit the type of CASTING$/);

  check("nothing is left for the length *, and an offset needs a length", [
    `ASSIGN p-a+4(*) TO <any>.`,
    `ASSIGN c+4(*) TO <any>.`,
    `ASSIGN c+four(*) TO <any>.`,
    `ASSIGN c+4 TO <any>.`,
  ], BOUNDS);

  check("not possible with an offset or length at all", [
    `ASSIGN c+4(1) TO FIELD-SYMBOL(<z1>).`,
    `ASSIGN p-a(5) TO FIELD-SYMBOL(<z2>).`,
    `ASSIGN c+4(1) TO <any> ELSE UNASSIGN.`,
  ], BOUNDS);

  check("no part of a parameter", [
    `ASSIGN f-a+4(1) TO <any>.`,
    `ASSIGN f-a(5) TO <any>.`,
    `ASSIGN local-a+4(1) TO <any>.`,
    `ASSIGN c10+12(1) TO <any>.`,
    `ASSIGN ref->a+4(1) TO <any>.`,
    `ASSIGN r->a+4(1) TO <any>.`,
    `ASSIGN r->*-a(5) TO <any>.`,
    `ASSIGN p-r->c+4(1) TO <any>.`,
    `ASSIGN o->hidden+4(1) TO <any>.`,
    `ASSIGN at-a+4(1) TO <any>.`,
    `ASSIGN me->at-a+4(1) TO <any>.`,
    `ASSIGN me->hidden+4(1) TO <any>.`,
    `ASSIGN sat+4(1) TO <any>.`,
  ], BOUNDS);

  check("numbers and structures keep their rules", [
    `ASSIGN i(4) TO <any>.`,
    `ASSIGN p5(5) TO <any>.`,
    `ASSIGN u(8) TO <any>.`,
    `ASSIGN g+8(1) TO <any>.`,
    `ASSIGN g+4(8) TO <any>.`,
    `ASSIGN g(12) TO <any>.`,
  ]);

  check("numbers and structures, outside", [
    `ASSIGN i+1(1) TO <any>.`,
    `ASSIGN p-i+1(1) TO <any>.`,
    `ASSIGN p5(6) TO <any>.`,
    `ASSIGN u+1(1) TO <any>.`,
    `ASSIGN g+12(1) TO <any>.`,
    `ASSIGN g(13) TO <any>.`,
    `ASSIGN p-g+4(9) TO <any>.`,
  ], /outside of the structure|exceeds the remaining length|does not permit substrings/);

  check("other statements", [
    `c10 = c+4(1).`,
    `WRITE c+4(1).`,
    `hc+4(1) = 'A'.`,
    `MOVE p-a(5) TO c10.`,
    `CLEAR hc+4(1).`,
    `GET REFERENCE OF c+4(1) INTO DATA(gr).`,
    `ASSIGN COMPONENT c+4(1) OF STRUCTURE f TO <any>.`,
  ], BOUNDS);

  it("RETURNING, and the parameter of an event handler", () => {
    expect(messages(`REPORT zfoo.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, b TYPE c LENGTH 4, END OF ty_f.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS ev EXPORTING VALUE(p) TYPE ty_f.
    METHODS handler FOR EVENT ev OF lcl IMPORTING p.
    METHODS ret RETURNING VALUE(r) TYPE ty_f.
    METHODS other.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD handler.
    FIELD-SYMBOLS <any> TYPE any.
    ASSIGN p-a+4(1) TO <any>.
  ENDMETHOD.
  METHOD ret.
    FIELD-SYMBOLS <any> TYPE any.
    ASSIGN r-a+4(1) TO <any>.
  ENDMETHOD.
  METHOD other.
    DATA p TYPE ty_f.
    FIELD-SYMBOLS <any> TYPE any.
    ASSIGN p-a+4(1) TO <any>.
  ENDMETHOD.
ENDCLASS.`).map(m => m.row)).to.deep.equal([22]);
  });

  it("subroutine", () => {
    expect(messages(`REPORT zfoo.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, b TYPE c LENGTH 4, END OF ty_f.
TYPES ty_t TYPE STANDARD TABLE OF ty_f WITH DEFAULT KEY.
FORM foo TABLES t TYPE ty_t USING c TYPE ty_c4 VALUE(v) TYPE ty_f u s STRUCTURE sy a-b TYPE ty_c4 CHANGING h TYPE ty_f.
  FIELD-SYMBOLS <any> TYPE any.
  ASSIGN t-a+4(1) TO <any>.
  ASSIGN c+4(1) TO <any>.
  ASSIGN v-a(5) TO <any>.
  ASSIGN u+4(1) TO <any>.
  ASSIGN s-msgv1+50(1) TO <any>.
  ASSIGN a-b+4(1) TO <any>.
  ASSIGN h-a+4(1) TO <any>.
  ASSIGN h-a+4(*) TO <any>.
ENDFORM.`).map(m => m.row)).to.deep.equal([14]);
  });

  it("function module", () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
<asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
<AREAT>test</AREAT><INCLUDES><SOBJ_NAME>LZFGTOP</SOBJ_NAME><SOBJ_NAME>SAPLZFG</SOBJ_NAME></INCLUDES>
<FUNCTIONS><item><FUNCNAME>Z_FM</FUNCNAME><SHORT_TEXT>test</SHORT_TEXT>
<IMPORT><RSIMP><PARAMETER>I_DATE</PARAMETER><TYP>D</TYP></RSIMP></IMPORT>
<CHANGING><RSCHA><PARAMETER>C_DATE</PARAMETER><TYP>D</TYP></RSCHA></CHANGING>
<EXPORT><RSEXP><PARAMETER>E_DATE</PARAMETER><TYP>D</TYP></RSEXP></EXPORT>
</item></FUNCTIONS></asx:values></asx:abap></abapGit>`;
    const code = `FUNCTION z_fm.
  DATA local TYPE d.
  FIELD-SYMBOLS <any> TYPE any.
  ASSIGN i_date+8(1) TO <any>.
  ASSIGN e_date(9) TO <any>.
  ASSIGN c_date+8(1) TO <any>.
  ASSIGN local+8(1) TO <any>.
  ASSIGN i_date+8(*) TO <any>.
ENDFUNCTION.`;
    const issues = runMulti([
      {filename: "zfg.fugr.xml", contents: xml},
      {filename: "zfg.fugr.lzfgtop.abap", contents: "FUNCTION-POOL zfg."},
      {filename: "zfg.fugr.saplzfg.abap", contents: "INCLUDE lzfgtop. INCLUDE lzfguxx."},
      {filename: "zfg.fugr.z_fm.abap", contents: code},
    ]);
    expect(issues.map(i => i.getStart().getRow())).to.deep.equal([7, 8]);
  });
});
