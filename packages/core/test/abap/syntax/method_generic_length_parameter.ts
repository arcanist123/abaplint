import {expect} from "chai";
import {runProgram} from "./syntax";

const types: {[name: string]: string} = {c1: "c1", c3: "c3", n3: "n3", x2: "x2", p5: "p5", d: "d", string: "string", flat: "flat",
  generic_p: "p", numeric: "numeric", simple: "simple"};

const setup = `
TYPES c1 TYPE c LENGTH 1.
TYPES c3 TYPE c LENGTH 3.
TYPES n1 TYPE n LENGTH 1.
TYPES n3 TYPE n LENGTH 3.
TYPES x1 TYPE x LENGTH 1.
TYPES x2 TYPE x LENGTH 2.
TYPES p3 TYPE p LENGTH 3.
TYPES p5 TYPE p LENGTH 5 DECIMALS 2.
TYPES: BEGIN OF flat, a TYPE c3, b TYPE c1, END OF flat.
DATA work TYPE flat.
CONSTANTS two TYPE i VALUE 2.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS changed EXPORTING VALUE(c) TYPE c3 VALUE(n) TYPE n3 OPTIONAL.
    METHODS constructor IMPORTING c TYPE c3 n TYPE n3 OPTIONAL.
    METHODS convert IMPORTING c TYPE c3 RETURNING VALUE(r) TYPE c3.
    METHODS run CHANGING pc TYPE c pn TYPE n px TYPE x pp TYPE p.
    CLASS-METHODS preferred IMPORTING c TYPE c3 OPTIONAL n TYPE n3 OPTIONAL PREFERRED PARAMETER n.
    CLASS-METHODS classic IMPORTING c TYPE c3 EXCEPTIONS failed.
${Object.entries(types).map(([name, type]) => `    CLASS-METHODS ref_${name} IMPORTING p TYPE ${type}.
    CLASS-METHODS val_${name} IMPORTING VALUE(p) TYPE ${type}.
    CLASS-METHODS exp_${name} EXPORTING p TYPE ${type}.
    CLASS-METHODS cha_${name} CHANGING p TYPE ${type}.`).join("\n")}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD convert.
  ENDMETHOD.
  METHOD preferred.
  ENDMETHOD.
  METHOD classic.
  ENDMETHOD.
${Object.keys(types).flatMap(name => ["ref", "val", "exp", "cha"].map(kind => `  METHOD ${kind}_${name}.
  ENDMETHOD.`)).join("\n")}
  METHOD run.
    DATA obj TYPE REF TO lcl.
    DATA text TYPE c3.
    DATA len TYPE i.
    DATA fixed TYPE c1.
    FIELD-SYMBOLS <c> TYPE c.
    FIELD-SYMBOLS <n> TYPE n.
    FIELD-SYMBOLS <x> TYPE x.
    FIELD-SYMBOLS <p> TYPE p.
    FIELD-SYMBOLS <like> LIKE <c>.
    FIELD-SYMBOLS <c1> TYPE c1.
    FIELD-SYMBOLS <n1> TYPE n1.
    FIELD-SYMBOLS <x1> TYPE x1.
    FIELD-SYMBOLS <p3> TYPE p3.
    FIELD-SYMBOLS <flat> TYPE flat.
    FIELD-SYMBOLS <simple> TYPE simple.
    FIELD-SYMBOLS <numeric> TYPE numeric.
    FIELD-SYMBOLS <decfloat> TYPE decfloat.
`;

function run(abap: string): string[] {
  return runProgram(setup + "    " + abap + `
  ENDMETHOD.
ENDCLASS.

FORM text USING p TYPE c3.
ENDFORM.
FORM digits USING p TYPE n3.
ENDFORM.
FORM bytes USING p TYPE x2.
ENDFORM.
FORM date USING p TYPE d.
ENDFORM.
FORM structure USING p STRUCTURE work.
ENDFORM.
FORM packed USING p TYPE p.
ENDFORM.
`).map(i => i.getMessage());
}

/** the actual parameter in all four kinds of parameters, the kinds with an issue */
function refused(actual: string, name: string): string[] {
  const calls: {[kind: string]: string} = {
    ref: `lcl=>ref_${name}( p = ${actual} ).`,
    val: `lcl=>val_${name}( p = ${actual} ).`,
    exp: `lcl=>exp_${name}( IMPORTING p = ${actual} ).`,
    cha: `lcl=>cha_${name}( CHANGING p = ${actual} ).`,
  };
  return Object.keys(calls).filter(kind => run(calls[kind]).length > 0);
}

describe("syntax, method parameter, actual parameter typed c, n, x or p without a length", () => {

  for (const [actual, name] of [
    ["<c>", "c1"], ["<c>", "c3"], ["<like>", "c3"], ["<n>", "n3"], ["<x>", "x2"], ["<p>", "p5"],
    ["pc", "c3"], ["pn", "n3"], ["px", "x2"], ["pp", "p5"],
    ["pc+1(2)", "c3"], ["pc(two)", "c3"], ["pc+1", "c3"], ["pc(len)", "c3"], ["pn+1(2)", "n3"], ["px+1(1)", "x2"],
    ["<c>+1(2)", "c3"], ["<n>+1(2)", "n3"], ["<x>+1(1)", "x2"],
    ["<p>", "generic_p"], ["pp", "generic_p"], ["<simple>", "generic_p"], ["<numeric>", "generic_p"],
    ["pp", "numeric"], ["pp", "simple"], ["<p>", "numeric"], ["<c>", "simple"],
  ]) {
    it(`${actual} for ${name}`, () => {
      expect(refused(actual, name)).to.deep.equal([]);
    });
  }

  for (const [actual, name] of [
    ["<c1>", "c3"], ["fixed", "c3"], ["<flat>-b", "c3"], ["<x1>", "x2"], ["<p3>", "p5"],
    ["<c>", "string"], ["pc+1(2)", "string"], ["pc+1(2)", "n3"], ["pc+1(2)", "d"], ["pn+1(2)", "d"], ["pc+1(2)", "flat"],
  ]) {
    it(`${actual} for ${name}, error`, () => {
      expect(refused(actual, name)).to.deep.equal(["ref", "val", "exp", "cha"]);
    });
  }

  it("IMPORTING by reference, a type that does not fit", () => {
    for (const call of ["ref_n3( <n1> )", "ref_n3( <c> )", "ref_c3( <n> )", "ref_c3( <x> )", "ref_d( <n> )", "ref_x2( <c> )",
      "ref_p5( <n> )", "ref_flat( <c> )", "ref_generic_p( <c> )", "ref_generic_p( <decfloat> )", "ref_x2( ( <x> ) )"]) {
      expect(run(`lcl=>${call}.`).length, call).to.equal(1);
    }
  });

  for (const statement of [
    "lcl=>ref_c3( @ ).",
    "CALL METHOD lcl=>ref_c3( @ ).",
    "CALL METHOD lcl=>ref_c3 EXPORTING p = @.",
    "CALL METHOD lcl=>classic EXPORTING c = @ EXCEPTIONS failed = 1.",
    "lcl=>classic( EXPORTING c = @ EXCEPTIONS failed = 1 ).",
    "obj->convert( @ ).",
    "convert( @ ).",
    "text = obj->convert( c = @ ) && 'a'.",
    "IF obj->convert( @ ) = text. ENDIF.",
    "obj->convert( EXPORTING c = @ RECEIVING r = text ).",
    "obj = NEW lcl( @ ).",
    "obj = NEW #( c = @ n = <n> ).",
    "CREATE OBJECT obj EXPORTING c = @ n = <n>.",
    "RAISE EVENT changed EXPORTING c = @ n = <n>.",
    "lcl=>preferred( c = @ n = <n> ).",
  ]) {
    it(statement, () => {
      expect(run(statement.replace("@", "<c>"))).to.deep.equal([]);
      expect(run(statement.replace("@", "<c1>")).length).to.equal(1);
    });
  }

  it("PREFERRED PARAMETER", () => {
    expect(run("lcl=>preferred( <n> ).")).to.deep.equal([]);
    expect(run("lcl=>preferred( <c> ).").length).to.equal(1);
  });

  it("the result in a field symbol without a length", () => {
    expect(run("<c> = obj->convert( <c> ).")).to.deep.equal([]);
    expect(run("obj->convert( EXPORTING c = <c> RECEIVING r = <c> ).")).to.deep.equal([]);
  });

  it("PERFORM, a part of a parameter without a length", () => {
    for (const call of ["text USING pc+1(2)", "digits USING pn+1(2)", "bytes USING px+1(1)", "structure USING pc+1(2)",
      "packed USING <simple>", "packed USING <numeric>"]) {
      expect(run(`PERFORM ${call}.`), call).to.deep.equal([]);
    }
    for (const call of ["digits USING pc+1(2)", "date USING pn+1(2)", "text USING <c1>", "packed USING <decfloat>"]) {
      expect(run(`PERFORM ${call}.`).length, call).to.equal(1);
    }
  });

});
