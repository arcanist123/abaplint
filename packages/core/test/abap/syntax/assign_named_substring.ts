import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {ABAPObject} from "../../../src/objects/_abap_object";

const DECLARATIONS = `REPORT zfoo.
INTERFACE lif.
  CONSTANTS five TYPE i VALUE 5.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS five TYPE i VALUE 5.
    CLASS-DATA sc TYPE c LENGTH 4.
    DATA c TYPE c LENGTH 4.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
TYPES: ty_c4 TYPE c LENGTH 4, ty_x4 TYPE x LENGTH 4, ty_p3 TYPE p LENGTH 3.
TYPES: BEGIN OF ty_f, a TYPE ty_c4, b TYPE ty_c4, END OF ty_f.
TYPES: BEGIN OF ty_m, a TYPE ty_c4, i TYPE i, j TYPE i, p TYPE ty_p3, q TYPE ty_p3, END OF ty_m.
CONSTANTS: zero TYPE i VALUE 0, one TYPE i VALUE 1, three TYPE i VALUE 3, four TYPE i VALUE 4, five TYPE i VALUE 5.
CONSTANTS: eight TYPE i VALUE 8, neg TYPE i VALUE -4, neg8 TYPE i VALUE -8.
CONSTANTS: kc TYPE c LENGTH 1 VALUE '5', kn TYPE n LENGTH 1 VALUE '5', kp TYPE p LENGTH 3 VALUE 5, k8 TYPE int8 VALUE 5.
CONSTANTS: BEGIN OF k, five TYPE i VALUE 5, END OF k, kf TYPE ty_f VALUE 'A'.
DATA: c TYPE ty_c4, n TYPE n LENGTH 4, d TYPE d, t TYPE t, x TYPE ty_x4, s TYPE string, off TYPE i.
DATA: i TYPE i, i8 TYPE int8, p TYPE ty_p3, p5 TYPE p LENGTH 5, fl TYPE f, d16 TYPE decfloat16, d34 TYPE decfloat34, u TYPE utclong.
DATA: f TYPE ty_f, m TYPE ty_m, rc TYPE REF TO ty_c4, rf TYPE REF TO ty_f, rm TYPE REF TO ty_m, ri TYPE REF TO i, obj TYPE REF TO lcl.
DATA itab TYPE STANDARD TABLE OF ty_f WITH EMPTY KEY.
DATA head TYPE STANDARD TABLE OF ty_f WITH HEADER LINE.
FIELD-SYMBOLS: <any> TYPE any, <simple> TYPE simple, <c> TYPE c, <x> TYPE x, <clike> TYPE clike, <numeric> TYPE numeric, <p> TYPE p.
FIELD-SYMBOLS: <c4> TYPE ty_c4, <x4> TYPE ty_x4, <f> TYPE ty_f, <m> TYPE ty_m, <i> TYPE i, <i8> TYPE int8, <p3> TYPE ty_p3.
FIELD-SYMBOLS <u> TYPE utclong.
FORM foo USING q TYPE ty_c4 qi TYPE i qm TYPE ty_m qu TYPE utclong.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

function check(title: string, statements: readonly string[], expected?: RegExp) {
  it(title, () => {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", DECLARATIONS + statements.join("\n") + "\nENDFORM.")).parse();
    const abap = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0];
    expect(abap.getStatements().filter(s => s.get() instanceof Unknown).map(s => s.concatTokens())).to.deep.equal([]);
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

describe("syntax, ASSIGN with a constant as the offset or length outside of the field", () => {
  check("accepted", [
    `ASSIGN c+one(4) TO <any>.`,
    `ASSIGN c+1(four) TO <any>.`,
    `ASSIGN c+four(1) TO <any>.`,
    `ASSIGN c(five) TO <any>.`,
    `ASSIGN c+5(one) TO <any>.`,
    `ASSIGN c+four(four) TO <any>.`,
    `ASSIGN c+five(0) TO <any>.`,
    `ASSIGN c+four(zero) TO <any>.`,
    `ASSIGN c+4(zero) TO <any>.`,
    `ASSIGN c+off(five) TO <any>.`,
    `ASSIGN c+one(*) TO <any>.`,
    `ASSIGN n+one(4) TO <any>.`,
    `ASSIGN d+one(8) TO <any>.`,
    `ASSIGN t+one(6) TO <any>.`,
    `ASSIGN x+one(4) TO <any>.`,
    `ASSIGN x(five) TO <any>.`,
    `ASSIGN f-a+one(4) TO <any>.`,
    `ASSIGN f-b+eight(4) TO <any>.`,
    `ASSIGN m-a+one(4) TO <any>.`,
    `ASSIGN kf-a+one(4) TO <any>.`,
    `ASSIGN rc->*+one(4) TO <any>.`,
    `ASSIGN rf->a+one(4) TO <any>.`,
    `ASSIGN head-a+one(4) TO <any>.`,
    `ASSIGN lcl=>sc+one(4) TO <any>.`,
    `ASSIGN obj->c+one(4) TO <any>.`,
    `ASSIGN <c4>+one(4) TO <any>.`,
    `ASSIGN <f>-a+five(1) TO <any>.`,
    `ASSIGN q+one(4) TO <any>.`,
    `ASSIGN sy-msgv1+one(50) TO <any>.`,
    `ASSIGN c+lcl=>five(1) TO <any>.`,
    `ASSIGN c+lif=>five(1) TO <any>.`,
    `ASSIGN c+k-five(1) TO <any>.`,
    `ASSIGN c+kc(1) TO <any>.`,
    `ASSIGN c+kn(1) TO <any>.`,
    `ASSIGN c+kp(1) TO <any>.`,
    `ASSIGN c+k8(1) TO <any>.`,
    `ASSIGN c+one(4) TO <simple>.`,
    `ASSIGN c(five) TO <c>.`,
    `ASSIGN c(five) TO <x>.`,
  ]);

  check("accepted, the type fits the field symbol or the type behind CASTING", [
    `ASSIGN c+one(4) TO <c4>.`,
    `ASSIGN c+1(four) TO <c4>.`,
    `ASSIGN c+eight(4) TO <c4>.`,
    `ASSIGN f-a+one(4) TO <c4>.`,
    `ASSIGN rc->*+one(4) TO <c4>.`,
    `ASSIGN q+one(4) TO <c4>.`,
    `ASSIGN c+one(4) TO <c4> CASTING.`,
    `ASSIGN c(five) TO <c4> CASTING.`,
    `ASSIGN c(five) TO <any> CASTING TYPE ty_c4.`,
    `ASSIGN c+one(4) TO <any> CASTING TYPE c.`,
    `ASSIGN c(five) TO <any> CASTING TYPE i.`,
    `ASSIGN c+one(4) TO <any> CASTING LIKE c.`,
    `ASSIGN d+one(8) TO <any> CASTING TYPE ty_f.`,
  ]);

  check("accepted, with RANGE", [
    `ASSIGN c+one(4) TO <any> RANGE c.`,
    `ASSIGN f-a+one(4) TO <any> RANGE f.`,
  ]);

  check("numbers are compared with the field", [
    `ASSIGN c+1(4) TO <any>.`,
    `ASSIGN c+4(1) TO <any>.`,
    `ASSIGN c(5) TO <any>.`,
    `ASSIGN n+1(4) TO <any>.`,
    `ASSIGN f-a(5) TO <any>.`,
    `ASSIGN x(5) TO <any>.`,
  ], /exceeds|outside the field/);

  check("outside of the field or structure", [
    `ASSIGN c+four(*) TO <any>.`,
    `ASSIGN c+four TO <any>.`,
    `ASSIGN f+one(8) TO <any>.`,
    `ASSIGN rf->*+one(8) TO <any>.`,
    `ASSIGN m+one(4) TO <any>.`,
    `ASSIGN c+one(4) TO <any> RANGE f.`,
    `ASSIGN f+one(8) TO <any> RANGE f.`,
  ], /exceeds|outside the field|outside of the structure/);

  check("the substring does not fit", [
    `ASSIGN c(five) TO <c4>.`,
    `ASSIGN c+four(1) TO <c4>.`,
    `ASSIGN c+5(one) TO <c4>.`,
    `ASSIGN c+five(0) TO <c4>.`,
    `ASSIGN c+four(zero) TO <c4>.`,
    `ASSIGN n+one(4) TO <c4>.`,
    `ASSIGN d+one(8) TO <c4>.`,
    `ASSIGN x+one(4) TO <c4>.`,
    `ASSIGN c+one(4) TO <i>.`,
    `ASSIGN c+one(4) TO <f>.`,
    `ASSIGN c+four(1) TO <c4> CASTING.`,
    `ASSIGN x+one(4) TO <c4> CASTING.`,
    `ASSIGN c+one(4) TO <any> CASTING TYPE ty_f.`,
  ], /does not fit/);

  check("forms of ASSIGN without an offset or length", [
    `ASSIGN c+one(4) TO FIELD-SYMBOL(<new1>).`,
    `ASSIGN c(five) TO FIELD-SYMBOL(<new2>).`,
    `ASSIGN c+one(4) TO <any> ELSE UNASSIGN.`,
  ], /exceeds/);

  check("every other statement", [
    `s = c+one(4).`,
    `MOVE c+one(4) TO s.`,
    `WRITE c+one(4).`,
    `CLEAR c+one(4).`,
    `c+one(4) = 'A'.`,
    `GET REFERENCE OF c+one(4) INTO rc.`,
    `IF c+one(4) = 'A'. ENDIF.`,
    `PERFORM bar IN PROGRAM zbar USING c+one(4).`,
    `ASSIGN COMPONENT c+one(4) OF STRUCTURE f TO <any>.`,
    `ASSIGN COMPONENT 'A' OF STRUCTURE c+one(4) TO <any>.`,
    `ASSIGN c TO <any> CASTING LIKE c+one(4).`,
    `ASSIGN itab[ a = c+one(4) ]-a TO <any>.`,
    `ASSIGN c TO <any> RANGE c+one(4).`,
  ], /exceeds/);
});
