import {expect} from "chai";
import {runProgram} from "./syntax";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_sub,
         a TYPE i,
       END OF ty_sub.
TYPES: BEGIN OF ty_row,
         sub   TYPE ty_sub,
         ref   TYPE REF TO ty_sub,
         texts TYPE STANDARD TABLE OF ty_sub WITH EMPTY KEY,
         name  TYPE string,
       END OF ty_row.
CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    DATA row TYPE ty_row.
    CLASS-DATA static TYPE ty_row.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
ENDCLASS.
CONSTANTS const TYPE string VALUE 'SUB'.
DATA row TYPE ty_row.
DATA sub TYPE ty_sub.
DATA subs TYPE STANDARD TABLE OF ty_sub WITH EMPTY KEY.
DATA int TYPE i.
DATA name TYPE string.
DATA dref TYPE REF TO data.
DATA rref TYPE REF TO ty_row.
DATA oref TYPE REF TO lcl_foo.
DATA object TYPE REF TO object.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <row> TYPE ty_row.
${statement}`;
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax.ts, a dynamic component as the target of MOVE-CORRESPONDING and READ TEXTPOOL", () => {

  const attributes = ["dref->('TEXTS')", "dref->(name)", "rref->('TEXTS')", "oref->('TEXTS')", "object->('TEXTS')", "row-ref->(name)",
    "row-('REF')->('TEXTS')", "dref->('REF')->('TEXTS')", "<any>-('REF')->('TEXTS')", "lcl_foo=>static-ref->('TEXTS')"];
  const components = ["row-('SUB')", "row-(name)", "row-(const)", "row-(row-name)", "row-(1)", "<row>-('SUB')", "<any>-('SUB')",
    "row-sub-('A')", "row-('SUB')-('A')", "row-('REF')->*", "oref->row-('SUB')", "lcl_foo=>static-(name)"];

  for (const target of [...attributes, ...components]) {
    it("fine, MOVE-CORRESPONDING, the type is only known at runtime: " + target, () => {
      expect(run(`MOVE-CORRESPONDING sub TO ${target}.`)).to.deep.equal([]);
      expect(run(`MOVE-CORRESPONDING EXACT subs TO ${target} EXPANDING NESTED TABLES.`)).to.deep.equal([]);
      expect(run(`MOVE-CORRESPONDING <any> TO ${target} KEEPING TARGET LINES.`)).to.deep.equal([]);
    });
  }

  for (const target of attributes) {
    it("fine, READ TEXTPOOL: " + target, () => {
      expect(run(`READ TEXTPOOL 'ZFOO' INTO ${target} LANGUAGE 'E'.`)).to.deep.equal([]);
    });
  }

  it("the name is unknown, reported once", () => {
    const message = `"nope" not found, findTop`;
    expect(run("MOVE-CORRESPONDING sub TO row-(nope).")).to.deep.equal([message]);
    expect(run("MOVE-CORRESPONDING sub TO dref->(nope).")).to.deep.equal([message]);
    expect(run("READ TEXTPOOL 'ZFOO' INTO dref->(nope).")).to.deep.equal([message]);
  });

  it("error, no component or attribute is possible", () => {
    expect(run("MOVE-CORRESPONDING sub TO nope-('SUB').").length).to.equal(1);
    expect(run("MOVE-CORRESPONDING sub TO int-('SUB').").length).to.equal(1);
    expect(run("MOVE-CORRESPONDING sub TO row->('SUB').").length).to.equal(1);
    expect(run("READ TEXTPOOL 'ZFOO' INTO row->('TEXTS').").length).to.equal(1);
  });

  it("error, the source is still checked", () => {
    expect(run("MOVE-CORRESPONDING int TO row-('SUB').").length).to.equal(1);
  });

});
