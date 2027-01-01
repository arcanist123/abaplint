import {expect} from "chai";
import {runProgram} from "./syntax";

const types: {[name: string]: string} = {c1: "TYPE c1", c3: "TYPE c3", like_c3: "LIKE text", n3: "TYPE n3", x2: "TYPE x2",
  p5: "TYPE p5", like_p5: "LIKE packed", string: "TYPE string", flat: "TYPE flat", generic_c: "TYPE c", generic_p: "TYPE p"};

const setup = `
TYPES c1 TYPE c LENGTH 1.
TYPES c3 TYPE c LENGTH 3.
TYPES n3 TYPE n LENGTH 3.
TYPES x1 TYPE x LENGTH 1.
TYPES x2 TYPE x LENGTH 2.
TYPES p3 TYPE p LENGTH 3.
TYPES p5 TYPE p LENGTH 5 DECIMALS 2.
TYPES: BEGIN OF flat, a TYPE c1, b TYPE c1, END OF flat.
DATA text TYPE c3.
DATA short TYPE c1.
DATA packed TYPE p5.
DATA texts TYPE STANDARD TABLE OF c3 WITH DEFAULT KEY.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <p> TYPE p.
FIELD-SYMBOLS <like> LIKE <c>.
FIELD-SYMBOLS <c1> TYPE c1.
FIELD-SYMBOLS <x1> TYPE x1.
FIELD-SYMBOLS <p3> TYPE p3.
FIELD-SYMBOLS <flat> TYPE flat.
`;

const forms = Object.entries(types).map(([name, type]) => `
FORM using_${name} USING p ${type}.
ENDFORM.
FORM using_value_${name} USING VALUE(p) ${type}.
ENDFORM.
FORM changing_${name} CHANGING p ${type}.
ENDFORM.
FORM changing_value_${name} CHANGING VALUE(p) ${type}.
ENDFORM.`).join("") + `
FORM several USING a TYPE c3 b TYPE x2 CHANGING c TYPE p5 d TYPE n3.
ENDFORM.
FORM tables TABLES t LIKE texts USING p TYPE c3.
ENDFORM.
`;

/** the FORMs are defined behind the code */
function run(abap: string): string[] {
  return runProgram(setup + abap + forms).map(i => i.getMessage());
}

/** the actual parameter in all four kinds of parameters, the kinds with an issue */
function refused(actual: string, name: string): string[] {
  return ["using", "using_value", "changing", "changing_value"].filter(kind =>
    run(`START-OF-SELECTION.\n  PERFORM ${kind}_${name} ${kind.split("_")[0].toUpperCase()} ${actual}.`).length > 0);
}

describe("syntax, PERFORM, actual parameter typed c, n, x or p without a length", () => {

  for (const [actual, name] of [
    ["<c>", "c1"], ["<c>", "c3"], ["<c>", "like_c3"], ["<like>", "c3"], ["<n>", "n3"], ["<x>", "x2"], ["<p>", "p5"],
    ["<p>", "like_p5"], ["<c>", "generic_c"], ["<p>", "generic_p"], ["<c>+1(2)", "c3"], ["<x>+1(1)", "x2"],
  ]) {
    it(`${actual} for ${name}`, () => {
      expect(refused(actual, name)).to.deep.equal([]);
    });
  }

  for (const [actual, name] of [
    ["<c1>", "c3"], ["short", "c3"], ["<flat>-a", "c3"], ["<x1>", "x2"], ["<p3>", "p5"], ["<n>", "c3"],
    ["<c>", "string"], ["<n>", "string"], ["<c>", "flat"], ["<x>", "generic_p"], ["<c>", "generic_p"],
  ]) {
    it(`${actual} for ${name}, error`, () => {
      expect(refused(actual, name)).to.deep.equal(["using", "using_value", "changing", "changing_value"]);
    });
  }

  it("several parameters", () => {
    expect(run("START-OF-SELECTION. PERFORM several USING <c> <x> CHANGING <p> <n>.")).to.deep.equal([]);
    expect(run("START-OF-SELECTION. PERFORM several USING <c> <x> <p> <n>.")).to.deep.equal([]);
    expect(run("START-OF-SELECTION. PERFORM several USING <c> <x1> CHANGING <p> <n>.").length).to.equal(1);
    expect(run("START-OF-SELECTION. PERFORM several USING <c> <x> CHANGING <p3> <n>.").length).to.equal(1);
  });

  it("with TABLES", () => {
    expect(run("START-OF-SELECTION. PERFORM tables TABLES texts USING <c>.")).to.deep.equal([]);
    expect(run("START-OF-SELECTION. PERFORM tables TABLES texts USING <c1>.").length).to.equal(1);
  });

  it("the field symbol visible at the PERFORM counts, not the global one with the same name", () => {
    for (const [declared, issues] of [["<c> TYPE c1", 1], ["<c1> TYPE c", 0]] as const) {
      const code = `FIELD-SYMBOLS ${declared}.
  PERFORM using_c3 USING ${declared.split(" ")[0]}.`;
      expect(run(`FORM local.\n  ${code}\nENDFORM.`).length, "FORM, " + declared).to.equal(issues);
      expect(run(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ${code}
  ENDMETHOD.
ENDCLASS.`).length, "METHOD, " + declared).to.equal(issues);
    }
  });

  it("parameters without a length", () => {
    expect(run(`FORM outer USING c TYPE c x TYPE x p TYPE p l LIKE <c>.
  FIELD-SYMBOLS <l> LIKE c.
  PERFORM using_c3 USING c.
  PERFORM using_c3 USING l.
  PERFORM using_c3 USING <l>.
  PERFORM using_x2 USING x.
  PERFORM using_p5 USING p.
  PERFORM outer USING <c> <x> <p> <c>.
ENDFORM.`)).to.deep.equal([]);
    expect(run(`FORM outer USING l LIKE <c1>.
  PERFORM using_c3 USING l.
ENDFORM.`).length).to.equal(1);
  });

});
