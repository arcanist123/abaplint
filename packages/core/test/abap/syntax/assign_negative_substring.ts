import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";
import {Assign} from "../../../src/abap/2_statements/statements";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {ABAPObject} from "../../../src/objects/_abap_object";

const DECLARATIONS = `REPORT zfoo.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA sc TYPE c LENGTH 4.
    CONSTANTS neg TYPE i VALUE -4.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
TYPES: ty_c4 TYPE c LENGTH 4, ty_c1 TYPE c LENGTH 1, ty_n1 TYPE n LENGTH 1.
TYPES: BEGIN OF ty_f, a TYPE c LENGTH 4, b TYPE c LENGTH 4, END OF ty_f.
DATA: f TYPE ty_f, c TYPE ty_c4, n TYPE n LENGTH 4, d TYPE d, x TYPE x LENGTH 4, i TYPE i, s TYPE string, u TYPE utclong, off TYPE i.
DATA: BEGIN OF o, h TYPE c LENGTH 2, g TYPE ty_f, END OF o.
DATA: BEGIN OF w, i TYPE i, x TYPE x LENGTH 4, c TYPE c LENGTH 2, END OF w.
DATA: BEGIN OF dp, a TYPE c LENGTH 4, s TYPE string, END OF dp.
DATA: BEGIN OF m, a TYPE c LENGTH 4, i TYPE i, END OF m.
DATA itab TYPE STANDARD TABLE OF ty_f WITH EMPTY KEY.
DATA head TYPE STANDARD TABLE OF ty_f WITH HEADER LINE.
DATA: ref TYPE REF TO ty_f, rc TYPE REF TO ty_c4, rd TYPE REF TO data.
CONSTANTS: neg TYPE i VALUE -4, one TYPE i VALUE 1, kf TYPE ty_f VALUE 'A'.
CONSTANTS: eight TYPE i VALUE 8, n8 TYPE int8 VALUE -4, np TYPE p LENGTH 3 VALUE -4, nq TYPE i VALUE '-4', other TYPE i VALUE neg.
CONSTANTS: c1 TYPE c LENGTH 2 VALUE '-4', c2 TYPE c LENGTH 2 VALUE '4-', nt TYPE n LENGTH 2 VALUE '-4', ns TYPE string VALUE \`-4\`.
CONSTANTS: BEGIN OF k, neg TYPE i VALUE -4, END OF k.
FIELD-SYMBOLS: <c> TYPE c, <any> TYPE any, <f> TYPE ty_f, <c4> TYPE ty_c4, <c1> TYPE ty_c1, <n1> TYPE ty_n1, <i> TYPE i.
FORM foo USING p TYPE ty_f q TYPE ty_c4 g TYPE c.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

function check(title: string, statements: readonly string[], expected?: RegExp) {
  it(title, () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", DECLARATIONS + statements.join("\n") + "\nENDFORM.")).parse();
    const found: string[][] = statements.map(() => []);
    for (const issue of reg.findIssues()) {
      if (["parser_error", "check_syntax", "unknown_types"].includes(issue.getKey())) {
        const index = issue.getStart().getRow() - FIRST_ROW;
        expect(index, issue.getMessage()).to.be.within(0, statements.length - 1);
        found[index].push(issue.getMessage());
      }
    }
    const wrong = found
      .map((messages, index) => ({statement: statements[index], messages}))
      .filter(({messages}) => expected === undefined ? messages.length > 0
        : messages.length !== 1 || expected.test(messages[0]) === false);
    expect(wrong).to.deep.equal([]);
  });
}

describe("syntax, ASSIGN with a negative number as the offset or length", () => {
  check("accepted, without RANGE", [
    `ASSIGN head-b+-4(1) TO <any>.`,
    `ASSIGN c+-4(1) TO <any>.`,
    `ASSIGN c+-400(1) TO <any>.`,
    `ASSIGN c+-4(*) TO <any>.`,
    `ASSIGN c+-0(1) TO <any>.`,
    `ASSIGN c(-0) TO <any>.`,
    `ASSIGN c+1(-1) TO <any>.`,
    `ASSIGN c+-4(-1) TO <any>.`,
    `ASSIGN c+-1(off) TO <any>.`,
    `ASSIGN c+off(-1) TO <any>.`,
    `ASSIGN c+neg(1) TO <any>.`,
    `ASSIGN c(-400) TO <any>.`,
    `ASSIGN c+5(-1) TO <any>.`,
    `ASSIGN c+-1(0) TO <any>.`,
    `ASSIGN c+-4(8) TO <any>.`,
    `ASSIGN c+-1(5) TO <any>.`,
    `ASSIGN c+5(-2) TO <any>.`,
    `ASSIGN c+4(-1) TO <any>.`,
    `ASSIGN m+-1(4) TO <any>.`,
    `ASSIGN m+3(-1) TO <any>.`,
    `ASSIGN m+-4(1) TO <any>.`,
    `ASSIGN m(-1) TO <any>.`,
    `ASSIGN f+-4(1) TO <any>.`,
    `ASSIGN f-b+-4(1) TO <any>.`,
    `ASSIGN f-b(-1) TO <any>.`,
    `ASSIGN n+-1(1) TO <any>.`,
    `ASSIGN d+-1(1) TO <any>.`,
    `ASSIGN x+-1(1) TO <any>.`,
    `ASSIGN i+-0(4) TO <any>.`,
    `ASSIGN <c>+-4 TO <any>.`,
    `ASSIGN <c>+-4(*) TO <any>.`,
    `ASSIGN <c>+-4(1) TO <any>.`,
    `ASSIGN <c>(-1) TO <any>.`,
    `ASSIGN <any>+-4(1) TO <any>.`,
    `ASSIGN <any>(-1) TO <any>.`,
    `ASSIGN <f>-b+-4(1) TO <any>.`,
    `ASSIGN <f>+-4(1) TO <any>.`,
    `ASSIGN <f>-b+-4 TO <any>.`,
    `ASSIGN <f>+-1 TO <any>.`,
    `ASSIGN <f>-b+-4(-1) TO <any>.`,
    `ASSIGN ref->b+-4(1) TO <any>.`,
    `ASSIGN ref->b(-1) TO <any>.`,
    `ASSIGN ref->*+-1(1) TO <any>.`,
    `ASSIGN rc->*+-1(1) TO <any>.`,
    `ASSIGN rc->*(-1) TO <any>.`,
    `ASSIGN lcl=>sc+-1(1) TO <any>.`,
    `ASSIGN kf-b+-4(1) TO <any>.`,
    `ASSIGN p-b+-4(1) TO <any>.`,
    `ASSIGN p-b(-1) TO <any>.`,
    `ASSIGN q+-1(1) TO <any>.`,
    `ASSIGN q+5(-1) TO <any>.`,
    `ASSIGN q+9(-1) TO <any>.`,
    `ASSIGN g+-1(1) TO <any>.`,
  ]);

  check("accepted, with RANGE", [
    `ASSIGN f-b+-4(1) TO <any> RANGE f.`,
    `ASSIGN f-b+-4(*) TO <any> RANGE f.`,
    `ASSIGN f-b+-5(*) TO <any> RANGE f.`,
    `ASSIGN f-b(-1) TO <any> RANGE f.`,
    `ASSIGN f-b+1(-1) TO <any> RANGE f.`,
    `ASSIGN f-b+-5(off) TO <any> RANGE f.`,
    `ASSIGN f-b+-4(off) TO <any> RANGE f.`,
    `ASSIGN f-b+4(-1) TO <any> RANGE f.`,
    `ASSIGN f-b+-4(4) TO <any> RANGE f.`,
    `ASSIGN f-b+-5(one) TO <any> RANGE f.`,
    `ASSIGN f-b+-4(0) TO <any> RANGE f.`,
    `ASSIGN f-b+-1(-3) TO <any> RANGE f.`,
    `ASSIGN f-b(-4) TO <any> RANGE f.`,
    `ASSIGN f-b+off(-4) TO <any> RANGE f.`,
    `ASSIGN <c>+-4(1) TO <any> RANGE f.`,
    `ASSIGN <f>-b+-5(1) TO <any> RANGE f.`,
    `ASSIGN o-g-b+-6(1) TO <any> RANGE o.`,
    `ASSIGN o-g-b+-4(1) TO <any> RANGE o-g.`,
    `ASSIGN o-g+-2(1) TO <any> RANGE o.`,
    `ASSIGN w-c+-4(1) TO <any> RANGE w.`,
    `ASSIGN w-x+-4(1) TO <any> RANGE w.`,
    `ASSIGN <f>-b+-5(1) TO <any> RANGE <f>.`,
    `ASSIGN f-b+-5(1) TO <any> RANGE <f>.`,
    `ASSIGN p-b+-5(1) TO <any> RANGE p.`,
    `ASSIGN p-b+-9(1) TO <any> RANGE p.`,
    `ASSIGN q+-1(1) TO <any> RANGE q.`,
    `ASSIGN head-b+-4(1) TO <any> RANGE head.`,
  ]);

  check("accepted, the type fits the field symbol", [
    `ASSIGN c+-1(1) TO <c1>.`,
    `ASSIGN c+-1(1) TO <c>.`,
    `ASSIGN c+-1(4) TO <c4>.`,
    `ASSIGN c+-1(off) TO <c4>.`,
    `ASSIGN c+-1(*) TO <c4>.`,
    `ASSIGN c(-1) TO <c>.`,
    `ASSIGN n+-1(1) TO <n1>.`,
    `ASSIGN <f>-b+-4(1) TO <c1>.`,
    `ASSIGN <f>-b+-4(4) TO <c4>.`,
    `ASSIGN <c>+-4(4) TO <c4>.`,
    `ASSIGN <c>+-4(1) TO <c4>.`,
    `ASSIGN <any>+-4(1) TO <c4>.`,
    `ASSIGN f-b+-4(4) TO <c4> RANGE f.`,
    `ASSIGN q+-1(4) TO <c4>.`,
    `ASSIGN g+-1(1) TO <c4>.`,
    `ASSIGN g+-1(4) TO <c4>.`,
    `ASSIGN g(-1) TO <c4>.`,
    `ASSIGN f+-1(4) TO <c4>.`,
  ]);

  check("accepted, with CASTING", [
    `ASSIGN c+-1(1) TO <any> CASTING TYPE c.`,
    `ASSIGN c+-1(1) TO <any> CASTING TYPE ty_c1.`,
    `ASSIGN c+-4(4) TO <any> CASTING LIKE c.`,
    `ASSIGN c+-1(4) TO <c4> CASTING.`,
    `ASSIGN c(-1) TO <any> CASTING TYPE c.`,
    `ASSIGN c(-1) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c(-1) TO <c4> CASTING.`,
    `ASSIGN f-b+-4(4) TO <c4> CASTING RANGE f.`,
    `ASSIGN <f>-b+-4(4) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN <f>-b+-4(4) TO <c4> CASTING.`,
    `ASSIGN <f>-b(-1) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN <c>+-4(1) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN q+-1(1) TO <any> CASTING TYPE c.`,
  ]);

  check("outside of the data object behind RANGE", [
    `ASSIGN f-b+-5(1) TO <any> RANGE f.`,
    `ASSIGN f-b+-4(8) TO <any> RANGE f.`,
    `ASSIGN f-b+-4(9) TO <any> RANGE f.`,
    `ASSIGN f-b(-5) TO <any> RANGE f.`,
    `ASSIGN f-a(-1) TO <any> RANGE f.`,
    `ASSIGN f-b+-4(-1) TO <any> RANGE f.`,
    `ASSIGN f-b+5(-1) TO <any> RANGE f.`,
    `ASSIGN f-a+9(-1) TO <any> RANGE f.`,
    `ASSIGN f+-1(1) TO <any> RANGE f.`,
    `ASSIGN f-a+-1(1) TO <any> RANGE f.`,
    `ASSIGN f-b+neg(8) TO <any> RANGE f.`,
    `ASSIGN f-b+1(-5) TO <any> RANGE f.`,
    `ASSIGN f-b+4(-5) TO <any> RANGE f.`,
    `ASSIGN f-b+-4(5) TO <any> RANGE f.`,
    `ASSIGN f-b+-5(0) TO <any> RANGE f.`,
    `ASSIGN f-b+-1(-4) TO <any> RANGE f.`,
    `ASSIGN f-b+off(-5) TO <any> RANGE f.`,
    `ASSIGN f(-1) TO <any> RANGE f.`,
    `ASSIGN o-g-b+-7(1) TO <any> RANGE o.`,
    `ASSIGN o-g-b+-5(1) TO <any> RANGE o-g.`,
    `ASSIGN o-g+-3(1) TO <any> RANGE o.`,
    `ASSIGN w-c+-5(1) TO <any> RANGE w.`,
    `ASSIGN w-x+-5(1) TO <any> RANGE w.`,
    `ASSIGN f-b+-5(1) TO <any> RANGE f(8).`,
    `ASSIGN f-b(-5) TO <any> RANGE f(8).`,
    `ASSIGN head-b+-5(1) TO <any> RANGE head.`,
  ], /outside of the data object behind RANGE/);

  check("not a part of the data object behind RANGE", [
    `ASSIGN c+-1(1) TO <any> RANGE f.`,
    `ASSIGN c(-1) TO <any> RANGE f.`,
    `ASSIGN ref->b+-4(1) TO <any> RANGE ref->*.`,
  ], /not a part of the data object behind RANGE/);

  check("the substring does not fit the field symbol or the type behind CASTING", [
    `ASSIGN c+-1(1) TO <c4>.`,
    `ASSIGN c+-1(5) TO <c4>.`,
    `ASSIGN c+-4(8) TO <c4>.`,
    `ASSIGN c+1(-1) TO <c4>.`,
    `ASSIGN c(-1) TO <c4>.`,
    `ASSIGN c(-1) TO <c1>.`,
    `ASSIGN c+-1(-1) TO <c4>.`,
    `ASSIGN c+-1(0) TO <c4>.`,
    `ASSIGN c+-1(1) TO <n1>.`,
    `ASSIGN n+-1(1) TO <c1>.`,
    `ASSIGN c+-1(1) TO <i>.`,
    `ASSIGN c+-1(1) TO <f>.`,
    `ASSIGN <f>-b+-4(1) TO <c4>.`,
    `ASSIGN <f>-b(-1) TO <c4>.`,
    `ASSIGN <c4>+-1(1) TO <c4>.`,
    `ASSIGN f-b+-4(1) TO <c4> RANGE f.`,
    `ASSIGN q+-1(1) TO <c4>.`,
    `ASSIGN q(-1) TO <c4>.`,
    `ASSIGN f+-1(1) TO <c4>.`,
    `ASSIGN f+-1(1) TO <f>.`,
    `ASSIGN f(-1) TO <f>.`,
    `ASSIGN c+-1(1) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+-4(8) TO <any> CASTING TYPE ty_f.`,
    `ASSIGN c+-1(1) TO <c4> CASTING.`,
    `ASSIGN f-b+-4(1) TO <c4> CASTING RANGE f.`,
    `ASSIGN <f>-b+-4(1) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN q+-1(1) TO <any> CASTING TYPE ty_c4.`,
  ], /does not fit/);

  check("an offset without a length", [
    `ASSIGN f-b+-4 TO <any> RANGE f.`,
    `ASSIGN c+-4 TO <any>.`,
    `ASSIGN c+-0 TO <any>.`,
    `ASSIGN ref->b+-4 TO <any>.`,
    `ASSIGN q+-4 TO <any>.`,
  ], /an offset needs a length/);

  check("outside of the field", [
    `ASSIGN f+-1(*) TO <any> RANGE f.`,
    `ASSIGN c+-4(400) TO <any>.`,
    `ASSIGN c+-1(9) TO <any>.`,
    `ASSIGN c+9(-1) TO <any>.`,
    `ASSIGN c+6(-1) TO <any>.`,
    `ASSIGN f+-1(9) TO <any>.`,
    `ASSIGN f+-1(10) TO <any>.`,
    `ASSIGN m+-1(5) TO <any>.`,
    `ASSIGN m+-1(9) TO <any>.`,
    `ASSIGN m+5(-1) TO <any>.`,
    `ASSIGN m+9(-1) TO <any>.`,
    `ASSIGN m+4(-1) TO <any>.`,
    `ASSIGN f+9(-1) TO <any>.`,
    `ASSIGN f+10(-1) TO <any>.`,
    `ASSIGN f+8(-1) TO <any>.`,
    `ASSIGN f+-1(*) TO <any>.`,
    `ASSIGN m+-1(*) TO <any>.`,
    `ASSIGN <f>+-1(*) TO <any>.`,
    `ASSIGN <f>+-1(9) TO <any>.`,
  ], /exceeds|outside the field|outside of the structure/);

  check("types without an offset or length", [
    `ASSIGN i+-1(1) TO <any>.`,
    `ASSIGN i(-4) TO <any>.`,
    `ASSIGN s+-1(1) TO <any>.`,
    `ASSIGN s(-1) TO <any>.`,
    `ASSIGN u+-1(1) TO <any>.`,
    `ASSIGN itab+-1(1) TO <any>.`,
    `ASSIGN ref+-1(1) TO <any>.`,
    `ASSIGN dp+-1(1) TO <any>.`,
    `ASSIGN dp(-1) TO <any>.`,
    `ASSIGN w+-1(1) TO <any>.`,
    `ASSIGN w(-1) TO <any>.`,
  ], /does not permit/);

  check("forms of ASSIGN without an offset or length", [
    `ASSIGN itab[ 1 ]-a+-1(1) TO <any>.`,
    `ASSIGN itab[ 1 ]+-1(1) TO <any>.`,
    `ASSIGN f-('A')+-1(1) TO <any>.`,
    `ASSIGN ref->('A')+-1(1) TO <any>.`,
    `ASSIGN c INCREMENT c+-1(1) TO <any>.`,
    `ASSIGN c+-1(1) TO <any> ELSE UNASSIGN.`,
    `ASSIGN <c>+-1(1) TO <any> ELSE UNASSIGN.`,
    `ASSIGN c+-1(1) TO FIELD-SYMBOL(<new1>).`,
    `ASSIGN <c>+-1(1) TO FIELD-SYMBOL(<new2>).`,
    `ASSIGN c(-1) TO FIELD-SYMBOL(<new3>).`,
  ], /not possible/);

  check("accepted, a negative constant", [
    `ASSIGN c+neg(8) TO <any>.`,
    `ASSIGN c+neg(9) TO <any>.`,
    `ASSIGN c+neg(400) TO <any>.`,
    `ASSIGN c+neg(eight) TO <any>.`,
    `ASSIGN c+neg(one) TO <any>.`,
    `ASSIGN c+neg(off) TO <any>.`,
    `ASSIGN c+neg(0) TO <any>.`,
    `ASSIGN c+neg(*) TO <any>.`,
    `ASSIGN c+neg(neg) TO <any>.`,
    `ASSIGN c(neg) TO <any>.`,
    `ASSIGN c+1(neg) TO <any>.`,
    `ASSIGN c+5(neg) TO <any>.`,
    `ASSIGN c+off(neg) TO <any>.`,
    `ASSIGN c+n8(8) TO <any>.`,
    `ASSIGN c+np(8) TO <any>.`,
    `ASSIGN c+nq(8) TO <any>.`,
    `ASSIGN c+other(8) TO <any>.`,
    `ASSIGN c+c1(8) TO <any>.`,
    `ASSIGN c+c2(8) TO <any>.`,
    `ASSIGN c+nt(8) TO <any>.`,
    `ASSIGN c+ns(8) TO <any>.`,
    `ASSIGN c+k-neg(8) TO <any>.`,
    `ASSIGN c+lcl=>neg(8) TO <any>.`,
    `ASSIGN n+neg(8) TO <any>.`,
    `ASSIGN d+neg(13) TO <any>.`,
    `ASSIGN x+neg(9) TO <any>.`,
    `ASSIGN f+neg(8) TO <any>.`,
    `ASSIGN m+neg(4) TO <any>.`,
    `ASSIGN f-b+neg(9) TO <any>.`,
    `ASSIGN ref->b+neg(8) TO <any>.`,
    `ASSIGN rc->*+neg(8) TO <any>.`,
    `ASSIGN head-b+neg(8) TO <any>.`,
    `ASSIGN lcl=>sc+neg(8) TO <any>.`,
    `ASSIGN kf-b+neg(8) TO <any>.`,
    `ASSIGN <c>+neg(8) TO <any>.`,
    `ASSIGN <c4>+neg(8) TO <any>.`,
    `ASSIGN <f>-b+neg(8) TO <any>.`,
    `ASSIGN <c4>+neg TO <any>.`,
    `ASSIGN q+neg(8) TO <any>.`,
    `ASSIGN q+neg(9) TO <any>.`,
    `ASSIGN f-b+neg(4) TO <any> RANGE f.`,
    `ASSIGN f-b+neg(eight) TO <any> RANGE f.`,
    `ASSIGN f+neg(8) TO <any> RANGE f.`,
    `ASSIGN c+neg(8) TO <c>.`,
    `ASSIGN c+neg(4) TO <c4>.`,
    `ASSIGN c+neg(off) TO <c4>.`,
    `ASSIGN c+neg(1) TO <c1>.`,
    `ASSIGN c+neg(8) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+neg(8) TO <any> CASTING TYPE c.`,
    `ASSIGN <c>+neg(1) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN f-b+neg(4) TO <c4> CASTING RANGE f.`,
  ]);

  check("a negative constant, outside of the field or structure", [
    `ASSIGN f+neg(9) TO <any>.`,
    `ASSIGN f+neg(13) TO <any>.`,
    `ASSIGN m+neg(5) TO <any>.`,
    `ASSIGN <f>+neg(9) TO <any>.`,
    `ASSIGN c+4(8) TO <any>.`,
    `ASSIGN c(8) TO <any>.`,
  ], /exceeds|outside the field|outside of the structure/);

  check("a negative constant, an offset without a length", [
    `ASSIGN c+neg TO <any>.`,
    `ASSIGN c+c2 TO <any>.`,
    `ASSIGN f-b+neg TO <any>.`,
    `ASSIGN ref->b+neg TO <any>.`,
    `ASSIGN q+neg TO <any>.`,
  ], /an offset needs a length/);

  check("a negative constant, the substring does not fit", [
    `ASSIGN c+neg(8) TO <c4>.`,
    `ASSIGN c+neg(eight) TO <c4>.`,
    `ASSIGN c+neg(1) TO <c4>.`,
    `ASSIGN c+neg(8) TO <f>.`,
    `ASSIGN n+neg(1) TO <c1>.`,
    `ASSIGN q+neg(1) TO <c4>.`,
    `ASSIGN <f>-b+neg(8) TO <c4>.`,
    `ASSIGN c+neg(8) TO <any> CASTING TYPE ty_f.`,
    `ASSIGN c+neg(8) TO <f> CASTING.`,
    `ASSIGN c+neg(1) TO <any> CASTING TYPE ty_c4.`,
  ], /does not fit/);

  check("a negative constant, forms of ASSIGN without an offset or length", [
    `ASSIGN c+neg(8) TO FIELD-SYMBOL(<new1>).`,
    `ASSIGN c(neg) TO FIELD-SYMBOL(<new2>).`,
    `ASSIGN c+neg(8) TO <any> ELSE UNASSIGN.`,
    `ASSIGN <c>+neg(1) TO <any> ELSE UNASSIGN.`,
    `ASSIGN c+lcl=>neg(8) TO <any> ELSE UNASSIGN.`,
  ], /not possible/);

  check("a negative constant, not a part of the data object behind RANGE", [
    `ASSIGN c+neg(8) TO <any> RANGE f.`,
    `ASSIGN ref->b+neg(1) TO <any> RANGE ref->*.`,
  ], /not a part of the data object behind RANGE/);

  check("a negative constant, WRITE TO and SUBMIT", [
    `WRITE 'A' TO c+neg(1).`,
    `WRITE 'A' TO c+neg(8).`,
    `WRITE 'A' TO c(neg).`,
    `SUBMIT (c+neg(1)).`,
    `SUBMIT (c+neg(8)).`,
  ]);

  check("a negative constant does not make the field longer elsewhere", [
    `s = c+neg(8).`,
    `CLEAR c+neg(8).`,
    `WRITE c+neg(8).`,
    `GET REFERENCE OF c+neg(8) INTO rd.`,
  ], /exceeds/);

  it("parser error for a blank, a second sign, a name with a minus, and everywhere else", () => {
    const valid = [
      "ASSIGN c+1(1) TO <any>.",
      "ASSIGN c+-1(1) TO <any>.",
      "ASSIGN c(-1) TO <any>.",
      "i = i + -1.",
    ];
    const invalid = [
      "ASSIGN c+ -4(1) TO <any>.",
      "ASSIGN c+- 4(1) TO <any>.",
      "ASSIGN c+ +4(1) TO <any>.",
      "ASSIGN c++4(1) TO <any>.",
      "ASSIGN c+--4(1) TO <any>.",
      "ASSIGN c(+-1) TO <any>.",
      "ASSIGN c(-+1) TO <any>.",
      "ASSIGN c(--1) TO <any>.",
      "ASSIGN c(- 1) TO <any>.",
      "ASSIGN c(-1 ) TO <any>.",
      "ASSIGN c+-off(1) TO <any>.",
      "ASSIGN c(-off) TO <any>.",
      "ASSIGN f-(c+-1(1)) TO <any>.",
      "ASSIGN tab[ a = c+-1(1) ] TO <any>.",
      "ASSIGN COMPONENT c+-1(1) OF STRUCTURE f TO <any>.",
      "ASSIGN COMPONENT s OF STRUCTURE f+-1(1) TO <any>.",
      "ASSIGN c+-1(1) INCREMENT 1 TO <any>.",
      "ASSIGN CAST ty_f( rd )->b+-4(1) TO <any>.",
      "ASSIGN c TO <any> RANGE f+-1(1).",
      "ASSIGN c TO <any> CASTING LIKE c+-1(1).",
      "c = c+-1(1).",
      "c = c(-1).",
      "c+-1(1) = c.",
      "WRITE c+-1(1).",
      "CLEAR c(-1).",
      "s = to_upper( c+-1(1) ).",
      "SORT tab BY a+-1(1).",
      "DATA z(-1) TYPE c.",
    ];
    const file = new MemoryFile("zfoo.prog.abap", [...valid, ...invalid].join("\n"));
    const abap = (new Registry().addFile(file).parse().getFirstObject() as ABAPObject).getABAPFiles()[0];
    const unknown = abap.getStatements().filter(s => s.get() instanceof Unknown).map(s => s.concatTokens());
    expect(unknown).to.deep.equal(invalid);
    expect(abap.getStatements()[1].get()).to.be.instanceof(Assign);
  });
});
