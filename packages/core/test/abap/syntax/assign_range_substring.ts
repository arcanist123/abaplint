import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";
import {Assign} from "../../../src/abap/2_statements/statements";
import {statementType} from "../_utils";

// "f" has 8 characters, "w" 20 bytes: a at 0, i at 8, z at 12, x at 16, and a gap of one byte at the end
const DECLARATIONS = `REPORT zfoo.
TYPES ty_c10 TYPE c LENGTH 10.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, b TYPE c LENGTH 4, END OF ty_f.
TYPES: BEGIN OF ty_s, g TYPE ty_f, h TYPE ty_f, i TYPE i, u TYPE utclong, END OF ty_s.
TYPES: BEGIN OF ty_inc, i TYPE i, a TYPE c LENGTH 1, END OF ty_inc.
CONSTANTS: four TYPE i VALUE 4, forty TYPE i VALUE 40, const TYPE ty_f VALUE 'A'.
DATA: f TYPE ty_f, s TYPE ty_s, c4 TYPE c LENGTH 4, c10 TYPE ty_c10, off TYPE i, name TYPE string.
DATA: BEGIN OF w, a TYPE c LENGTH 3, i TYPE i, z TYPE c LENGTH 2, x TYPE x LENGTH 3, END OF w.
DATA: BEGIN OF v, n TYPE n LENGTH 4, d TYPE d, t TYPE t, b TYPE c LENGTH 1, END OF v.
DATA: BEGIN OF deep, a TYPE c LENGTH 4, str TYPE string, END OF deep.
DATA: BEGIN OF dec, a TYPE c LENGTH 4, e TYPE decfloat34, b TYPE c LENGTH 4, END OF dec.
DATA BEGIN OF inc.
INCLUDE TYPE ty_inc AS grp RENAMING WITH SUFFIX _x.
DATA b TYPE c LENGTH 1.
DATA END OF inc.
DATA head TYPE STANDARD TABLE OF ty_f WITH HEADER LINE.
DATA: tab TYPE STANDARD TABLE OF ty_f WITH EMPTY KEY, void TYPE cl_void=>ty.
DATA: ref TYPE REF TO ty_f, refs TYPE REF TO ty_s, ref10 TYPE REF TO ty_c10, data TYPE REF TO data.
FIELD-SYMBOLS: <any> TYPE any, <f> TYPE ty_f, <s> TYPE ty_s, <r> TYPE REF TO ty_f, <c> TYPE c.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA st TYPE ty_f.
    CLASS-DATA sst TYPE ty_f.
    CONSTANTS k TYPE ty_f VALUE 'A'.
    METHODS run IMPORTING p TYPE ty_s r TYPE REF TO ty_s any TYPE any VALUE(val) TYPE ty_s c TYPE ty_c10.
ENDCLASS.
DATA lo TYPE REF TO lcl.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA local TYPE ty_f.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

/** the messages of each statement, all of them are in one method */
function run(statements: readonly string[]): string[][] {
  const ret: string[][] = statements.map(() => []);
  const file = new MemoryFile("zfoo.prog.abap", DECLARATIONS + statements.join("\n") + "\n  ENDMETHOD.\nENDCLASS.");
  for (const issue of new Registry().addFile(file).parse().findIssues()) {
    if (["parser_error", "check_syntax", "unknown_types"].includes(issue.getKey())) {
      const index = issue.getStart().getRow() - FIRST_ROW;
      expect(index, issue.getMessage()).to.be.within(0, statements.length - 1);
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
const RANGE = /outside of the data object behind RANGE/;

statementType([
  `ASSIGN f-a(5) TO <any> RANGE f.`,
  `ASSIGN f-a+4(1) TO <any> CASTING TYPE c RANGE f.`,
  `ASSIGN ref->a+4(1) TO <any> RANGE ref->*.`,
], "ASSIGN with an offset and RANGE", Assign);

describe("check_syntax, ASSIGN with an offset or length and RANGE", () => {

  check("inside of the data object behind RANGE", [
    `ASSIGN f-a TO <any> RANGE f.`,
    `ASSIGN f-a(5) TO <any> RANGE f.`,
    `ASSIGN f-a(8) TO <any> RANGE f.`,
    `ASSIGN f-a+4(1) TO <any> RANGE f.`,
    `ASSIGN f-a+4(4) TO <any> RANGE f.`,
    `ASSIGN f-a+2(4) TO <any> RANGE f.`,
    `ASSIGN F-A+4(1) TO <any> RANGE f.`,
    `ASSIGN f-a+4(0) TO <any> RANGE f.`,
    `ASSIGN f-a+8(0) TO <any> RANGE f.`,
    `ASSIGN f-a+2(*) TO <any> RANGE f.`,
    `ASSIGN c10+9(1) TO <any> RANGE c10.`,
    `ASSIGN f-b+3(1) TO <any> RANGE f.`,
    `ASSIGN s-g-b+4(8) TO <any> RANGE s.`,
    `ASSIGN s-g-a+4(4) TO <any> RANGE s-g.`,
    `ASSIGN s-g+4(4) TO <any> RANGE s-g.`,
    `ASSIGN s-u(8) TO <any> RANGE s.`,
    `ASSIGN const-a+4(1) TO <any> RANGE const.`,
    `ASSIGN head-a+4(4) TO <any> RANGE head.`,
    `ASSIGN sy-msgv1+50(50) TO <any> RANGE sy.`,
    `ASSIGN local-a+4(1) TO <any> RANGE local.`,
    `ASSIGN void-a+4(1) TO <any> RANGE void.`,
  ]);

  check("with other additions", [
    `ASSIGN f-a+4(1) TO <any> CASTING TYPE c RANGE f.`,
    `ASSIGN f-a(5) TO <any> CASTING TYPE (name) RANGE f.`,
    `ASSIGN f-a(5) TO <any> CASTING LIKE f-a RANGE f.`,
    `ASSIGN f-a+4(1) TO <c> RANGE f.`,
    `ASSIGN f-a INCREMENT 1 TO <any> RANGE f.`,
  ]);

  check("the alignment gaps belong to the structure", [
    `ASSIGN w-a+3(1) TO <any> RANGE w.`,
    `ASSIGN w-a+6(4) TO <any> RANGE w.`,
    `ASSIGN w-z+2(2) TO <any> RANGE w.`,
    `ASSIGN w-x(4) TO <any> RANGE w.`,
    `ASSIGN inc-a_x+3(1) TO <any> RANGE inc.`,
    `ASSIGN dec-a+16(1) TO <any> RANGE dec.`,
    `ASSIGN v-n+4(15) TO <any> RANGE v.`,
    `ASSIGN v-d+8(7) TO <any> RANGE v.`,
    `ASSIGN v-t(7) TO <any> RANGE v.`,
  ]);

  check("a variable or constant is left to the runtime", [
    `ASSIGN f-a+four(four) TO <any> RANGE f.`,
    `ASSIGN f-a+forty(1) TO <any> RANGE f.`,
    `ASSIGN f-a+forty(8) TO <any> RANGE f.`,
    `ASSIGN f-a(forty) TO <any> RANGE f.`,
    `ASSIGN f-a+7(forty) TO <any> RANGE f.`,
    `ASSIGN f-a+40(off) TO <any> RANGE f.`,
    `ASSIGN f-a+off(8) TO <any> RANGE f.`,
  ]);

  check("behind a reference, a class or me", [
    `ASSIGN refs->g-a+4(4) TO <any> RANGE refs->g.`,
    `ASSIGN refs->*-g-a+4(1) TO <any> RANGE refs->g.`,
    `ASSIGN r->g-a+4(1) TO <any> RANGE r->g.`,
    `ASSIGN lo->st-a+4(1) TO <any> RANGE lo->st.`,
    `ASSIGN lcl=>sst-a+4(1) TO <any> RANGE lcl=>sst.`,
    `ASSIGN me->st-a+4(1) TO <any> RANGE me->st.`,
    `ASSIGN st-a+4(1) TO <any> RANGE me->st.`,
    `ASSIGN sst-a+4(1) TO <any> RANGE me->sst.`,
    `ASSIGN k-a+4(1) TO <any> RANGE me->k.`,
  ]);

  check("the limits are not known for a field symbol, a parameter or a generic range", [
    `ASSIGN f-a+400(1) TO <any> RANGE <f>.`,
    `ASSIGN f-a+8(1) TO <any> RANGE <s>-g.`,
    `ASSIGN c4+4(1) TO <any> RANGE <any>.`,
    `ASSIGN ref->a+4(1) TO <any> RANGE <f>.`,
    `ASSIGN <f>-a+4(1) TO <any> RANGE f.`,
    `ASSIGN c10+20(1) TO <any> RANGE data->*.`,
    `ASSIGN p-g-a+8(1) TO <any> RANGE p-g.`,
    `ASSIGN val-g-a+8(1) TO <any> RANGE val-g.`,
    `ASSIGN f-a+4(1) TO <any> RANGE p-g.`,
    `ASSIGN p-g-a+4(1) TO <any> RANGE f.`,
    `ASSIGN local-a+4(1) TO <any> RANGE any.`,
    `ASSIGN c+12(1) TO <any> RANGE c.`,
    `ASSIGN deep-a+4(1) TO <any> RANGE deep.`,
  ]);

  check("outside of the data object behind RANGE", [
    `ASSIGN f-a(9) TO <any> RANGE f.`,
    `ASSIGN f-a+4(5) TO <any> RANGE f.`,
    `ASSIGN f-a+8(1) TO <any> RANGE f.`,
    `ASSIGN f-a+9(0) TO <any> RANGE f.`,
    `ASSIGN f-a+40(1) TO <any> RANGE f.`,
    `ASSIGN f-a+40(1) TO <any> CASTING TYPE c RANGE f.`,
    `ASSIGN f-b(5) TO <any> RANGE f.`,
    `ASSIGN f-b+4(1) TO <any> RANGE f.`,
    `ASSIGN f-a+off(40) TO <any> RANGE f.`,
    `ASSIGN f-a+four(9) TO <any> RANGE f.`,
    `ASSIGN c10+12(1) TO <any> RANGE c10.`,
    `ASSIGN c10(11) TO <any> RANGE c10.`,
    `ASSIGN c10+off(11) TO <any> RANGE c10.`,
    `ASSIGN ref10->*+12(1) TO <any> RANGE ref10->*.`,
    `ASSIGN s-g-a+4(5) TO <any> RANGE s-g.`,
    `ASSIGN s-g-a(5) TO <any> RANGE s-g-a.`,
    `ASSIGN refs->g-a+8(1) TO <any> RANGE refs->g.`,
    `ASSIGN r->g-a+8(1) TO <any> RANGE r->g.`,
    `ASSIGN lo->st-a+8(1) TO <any> RANGE lo->st.`,
    `ASSIGN st-a+8(1) TO <any> RANGE me->st.`,
    `ASSIGN lcl=>sst-a+8(1) TO <any> RANGE lcl=>sst.`,
    `ASSIGN head-a+8(1) TO <any> RANGE head.`,
    `ASSIGN w-a+6(5) TO <any> RANGE w.`,
    `ASSIGN w-z+2(3) TO <any> RANGE w.`,
    `ASSIGN w-x(5) TO <any> RANGE w.`,
    `ASSIGN inc-a_x+4(1) TO <any> RANGE inc.`,
    `ASSIGN v-d+8(8) TO <any> RANGE v.`,
  ], RANGE);

  check("the bounds of the field are checked if it is not a part of the data object behind RANGE", [
    `ASSIGN c4+4(1) TO <any> RANGE f.`,
    `ASSIGN f-a+4(1) TO <any> RANGE s.`,
    `ASSIGN f-a+4(1) TO <any> RANGE tab.`,
    `ASSIGN f-a+4(1) TO <any> RANGE name.`,
    `ASSIGN f-a+4(1) TO <any> RANGE ref->*.`,
    `ASSIGN f-a+4(1) TO <any> RANGE <r>->*.`,
    `ASSIGN ref->a+4(1) TO <any> RANGE ref->*.`,
    `ASSIGN ref->*-a+4(1) TO <any> RANGE ref->*.`,
    `ASSIGN ref->a(5) TO <any> RANGE f.`,
    `ASSIGN inc-a_x+1(1) TO <any> RANGE inc-grp.`,
    `ASSIGN st-a+4(1) TO <any> RANGE st.`,
    `ASSIGN me->st-a+4(1) TO <any> RANGE st.`,
    `ASSIGN local-a+4(1) TO <any> RANGE me->st.`,
    `ASSIGN f-a+4(1) TO <any> RANGE tab[ 1 ].`,
  ], BOUNDS);

  check("nothing is left for the length *, and an offset needs a length", [
    `ASSIGN f-a+4(*) TO <any> RANGE f.`,
    `ASSIGN f-a+four(*) TO <any> RANGE f.`,
    `ASSIGN f-a+4(*) TO <any> RANGE <f>.`,
    `ASSIGN f-a+4 TO <any> RANGE f.`,
    `ASSIGN f-a+4 TO <any> RANGE <f>.`,
  ], BOUNDS);

  check("numbers and structures keep their rules", [
    `ASSIGN s-g+8(1) TO <any> RANGE s.`,
    `ASSIGN s-g(9) TO <any> RANGE s.`,
    `ASSIGN s-g+4(5) TO <any> RANGE s.`,
    `ASSIGN s-g+8(1) TO <any> RANGE <s>.`,
    `ASSIGN s-i+1(1) TO <any> RANGE s.`,
    `ASSIGN s-u+1(1) TO <any> RANGE s.`,
  ], /outside of the structure|exceeds the remaining length|does not permit substrings/);

  check("without RANGE", [
    `ASSIGN f-a(5) TO <any>.`,
    `ASSIGN f-a+4(1) TO <any>.`,
    `ASSIGN f-a+four(*) TO <any>.`,
    `ASSIGN f-a+4(1) TO <any> CASTING TYPE c.`,
    `ASSIGN c10+12(1) TO <any>.`,
  ], BOUNDS);

  check("an unknown data object behind RANGE is reported once", [
    `ASSIGN f-a+4(1) TO <any> RANGE nope.`,
  ], /nope/);

  it("a variable with a dash in its name is not a component", () => {
    const abap = `REPORT zfoo.
DATA: BEGIN OF a, c TYPE c LENGTH 4, d TYPE c LENGTH 4, END OF a.
DATA a-b TYPE c LENGTH 4.
FIELD-SYMBOLS <any> TYPE any.
ASSIGN a-c+4(1) TO <any> RANGE a.
ASSIGN a-b+4(1) TO <any> RANGE a-b.
ASSIGN a-b+4(1) TO <any> RANGE a.`;
    const issues = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse().findIssues()
      .filter(i => i.getKey() === "check_syntax").map(i => i.getStart().getRow());
    expect(issues).to.deep.equal([6, 7]);
  });

  it("the parameters of a subroutine", () => {
    const abap = `REPORT zfoo.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, b TYPE c LENGTH 4, END OF ty_f.
FORM foo USING p TYPE ty_f VALUE(v) TYPE ty_f.
  FIELD-SYMBOLS <any> TYPE any.
  ASSIGN p-a+8(1) TO <any> RANGE p.
  ASSIGN v-a+8(1) TO <any> RANGE v.
ENDFORM.`;
    const issues = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse().findIssues()
      .filter(i => i.getKey() === "check_syntax").map(i => i.getMessage());
    expect(issues).to.deep.equal([]);
  });
});
