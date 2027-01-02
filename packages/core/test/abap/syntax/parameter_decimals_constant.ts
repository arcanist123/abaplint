import {expect} from "chai";
import {runProgram} from "./syntax";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

const declarations = `
CONSTANTS k0 TYPE i VALUE 0.
CONSTANTS k3 TYPE i VALUE 3.
CONSTANTS k16 TYPE i VALUE 16.
CONSTANTS km TYPE i VALUE -1.
CONSTANTS kk TYPE i VALUE k3.
CONSTANTS cc TYPE c VALUE 'A'.
CONSTANTS c5 TYPE c VALUE '5'.
CONSTANTS s5 TYPE string VALUE '5'.
CONSTANTS n4 TYPE n LENGTH 2 VALUE '04'.
CONSTANTS p2 TYPE p LENGTH 3 DECIMALS 1 VALUE '2.0'.
CONSTANTS x3 TYPE x VALUE '03'.
CONSTANTS: BEGIN OF cs, i TYPE i VALUE 2, END OF cs.
DATA v TYPE i VALUE 4.
DATA: BEGIN OF vs, i TYPE i, END OF vs.
DATA dref TYPE REF TO i.
FIELD-SYMBOLS <fs> TYPE i.
INTERFACE lif.
  CONSTANTS g TYPE i VALUE 4.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES alias FOR lif~g.
    CONSTANTS g TYPE i VALUE 4.
    CONSTANTS c TYPE c LENGTH 2 VALUE '3'.
    CONSTANTS m TYPE i VALUE -3.
    CONSTANTS: BEGIN OF sc, f TYPE i VALUE 2, END OF sc.
    CLASS-DATA d TYPE i.
    CLASS-DATA so TYPE REF TO lcl.
    DATA i TYPE i.
  PROTECTED SECTION.
    CONSTANTS pk TYPE i VALUE 4.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM lcl.
ENDCLASS.
DATA oref TYPE REF TO lcl.
DATA sref TYPE REF TO lsub.
DATA iref TYPE REF TO lif.
DATA obj TYPE REF TO object.
DATA void TYPE REF TO cl_void.
DATA: BEGIN OF st, o TYPE REF TO lcl, END OF st.
FIELD-SYMBOLS <ref> TYPE REF TO lcl.
`;

/** the issues of the parameter, and of a reference to a packed number with the decimals */
function run(parameter: string, length: number, decimals: number): string[] {
  return runProgram(declarations + `
PARAMETERS a ${parameter}.
TYPES ty TYPE p LENGTH ${length} DECIMALS ${decimals}.
DATA ref TYPE REF TO ty.
START-OF-SELECTION.
  GET REFERENCE OF a INTO ref.`).map(i => i.getMessage());
}

describe("syntax.ts, PARAMETERS, DECIMALS with a constant or a literal", () => {

  const tests: [string, number][] = [
    ["3", 3],
    ["03", 3],
    ["'3'", 3],
    ["`3`", 3],
    ["'0' & '3'", 3],
    ["k3", 3],
    ["kk", 3],
    ["c5", 5],
    ["s5", 5],
    ["n4", 4],
    ["cs-i", 2],
    ["lif=>g", 4],
    ["lcl=>g", 4],
    // behind a reference
    ["oref->g", 4],
    ["oref->c", 3],
    ["oref->sc-f", 2],
    ["oref->so->g", 4],
    ["oref->lif~g", 4],
    ["oref->alias", 4],
    ["sref->g", 4],
    ["sref->alias", 4],
    ["iref->g", 4],
    ["lcl=>so->sc-f", 2],
    ["st-o->g", 4],
    ["<ref>->g", 4],
    // no more than 14
    ["14", 14],
    ["15", 14],
    ["'16'", 14],
    ["k16", 14],
    // anything else stands for 0
    ["0", 0],
    ["k0", 0],
    ["-3", 0],
    ["km", 0],
    ["''", 0],
    ["' 3'", 0],
    ["'A'", 0],
    ["'3'(001)", 0],
    ["TEXT-001", 0],
    ["cc", 0],
    ["p2", 0],
    ["c5(1)", 0],
    ["c5+0(1)", 0],
    ["v", 0],
    ["vs-i", 0],
    ["dref->*", 0],
    ["<fs>", 0],
    ["lcl=>d", 0],
    ["nope", 0],
    ["space", 0],
    ["sy-tabix", 0],
    ["oref->m", 0],
    ["oref->c(1)", 0],
    ["oref->c+0(1)", 0],
    ["oref->d", 0],
    ["oref->i", 0],
    ["oref->pk", 0],
    ["oref->nope", 0],
    ["oref->so->nope", 0],
    ["obj->g", 0],
    ["dref->g", 0],
    ["nope->g", 0],
    // an operand in parentheses is not evaluated
    ["(3)", 0],
    ["('3')", 0],
    ["(k3)", 0],
    ["(cs-i)", 0],
    ["(lcl=>g)", 0],
    ["(oref->g)", 0],
    ["(v)", 0],
    ["(nope)", 0],
  ];
  for (const [operand, decimals] of tests) {
    it(`DECIMALS ${operand}, has ${decimals}`, () => {
      const parameter = `TYPE p LENGTH 8 DECIMALS ${operand}`;
      expect(run(parameter, 8, decimals)).to.deep.equal([]);
      expect(run(parameter, 8, decimals + 1).length).to.equal(1);
    });
  }

  it("the order of the additions does not matter", () => {
    expect(run("DECIMALS k3 TYPE p", 8, 3)).to.deep.equal([]);
    expect(run("DEFAULT 1 DECIMALS k3 OBLIGATORY LENGTH k3 TYPE p", 3, 3)).to.deep.equal([]);
    expect(run("TYPE p DECIMALS '3' DEFAULT '1.234' MODIF ID abc", 8, 3)).to.deep.equal([]);
  });

  it("the value is not known, no issues", () => {
    expect(run("TYPE p DECIMALS x3", 8, 3)).to.deep.equal([]);
    expect(run("TYPE p DECIMALS cl_void=>g", 8, 3)).to.deep.equal([]);
    expect(run("TYPE p DECIMALS void->g", 8, 3)).to.deep.equal([]);
    expect(run("TYPE p DECIMALS void->o->g", 8, 3)).to.deep.equal([]);
  });

  it("references of the variable and the constant", () => {
    const code = declarations + "PARAMETERS a TYPE p DECIMALS oref->g.";
    const row = code.split("\n").length;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
    const found: string[] = [];
    const collect = (node: ISpaghettiScopeNode) => {
      for (const r of node.getData().references.filter(r => r.position.getStart().getRow() === row)) {
        found.push(`${r.referenceType} ${r.position.getName()} -> ${r.resolved?.getName()}`);
      }
      node.getChildren().forEach(collect);
    };
    collect(new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti.getTop());
    expect(found).to.deep.equal(["Read From oref -> oref", "Read From g -> g"]);
  });

});
