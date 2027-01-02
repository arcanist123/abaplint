import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {TableType} from "../../../src/abap/types/basic";

const definitions = `REPORT zfoobar.
INTERFACE lif.
  CONSTANTS k TYPE i VALUE 6.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS k TYPE i VALUE 7.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
FORM foo.
  CONSTANTS k TYPE i VALUE 5.
  CONSTANTS c TYPE c LENGTH 2 VALUE '5'.
  CONSTANTS: BEGIN OF s,
               n TYPE i VALUE 8,
             END OF s.
  DATA ref TYPE REF TO lcl.
  DATA v TYPE i.
`;

/** the findings, the type of the table t, and the names of the data that is read behind OCCURS */
function run(declaration: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", `${definitions}${declaration}
  CLEAR t.
ENDFORM.`)).parse();
  const object = reg.getFirstObject() as ABAPObject;
  expect(object.getABAPFiles()[0].getStructure(), declaration).to.not.equal(undefined);
  const result = new SyntaxLogic(reg, object).run();

  let type: unknown = undefined;
  const reads: string[] = [];
  const row = definitions.split("\n").length;
  const walk = (node: ISpaghettiScopeNode) => {
    type = node.getData().vars["T"]?.getType() ?? type;
    for (const r of node.getData().references) {
      if (r.referenceType === ReferenceType.DataReadReference && r.position.getStart().getRow() === row) {
        reads.push(r.position.getName());
      }
    }
    node.getChildren().forEach(walk);
  };
  walk(result.spaghetti.getTop());
  return {
    issues: result.issues.map(i => i.getMessage()),
    header: type instanceof TableType && type.isWithHeader(),
    size: type instanceof TableType ? type.getOptions().initialSize : undefined,
    reads,
  };
}

const declarations: {[name: string]: (operand: string) => string} = {
  "STATICS BEGIN OF": o => `STATICS: BEGIN OF t OCCURS ${o}, d TYPE i, END OF t.`,
  "DATA BEGIN OF": o => `DATA: BEGIN OF t OCCURS ${o}, d TYPE i, END OF t.`,
  "STATICS": o => `STATICS t TYPE i OCCURS ${o} WITH HEADER LINE.`,
  "DATA": o => `DATA t TYPE i OCCURS ${o} WITH HEADER LINE.`,
};

describe("syntax, OCCURS with a constant", () => {
  const operands: {operand: string, size: number | undefined, reads: string[]}[] = [
    {operand: "4", size: 4, reads: []},
    {operand: "00005", size: 5, reads: []},
    {operand: "k", size: 5, reads: ["k"]},
    {operand: "!k", size: 5, reads: ["k"]},
    {operand: "c", size: 5, reads: ["c"]},
    {operand: "s-n", size: 8, reads: ["s"]},
    {operand: "lcl=>k", size: 7, reads: ["k"]},
    {operand: "lif=>k", size: 6, reads: ["k"]},
    // the value is not looked up
    {operand: "ref->k", size: undefined, reads: ["ref", "k"]},
    {operand: "'5'", size: 5, reads: []},
    {operand: "`5`", size: 5, reads: []},
    {operand: "'1' & '2'", size: 12, reads: []},
    {operand: "''", size: 0, reads: []},
  ];

  for (const [name, declaration] of Object.entries(declarations)) {
    for (const {operand, size, reads} of operands) {
      it(`${name}, OCCURS ${operand}`, () => {
        expect(run(declaration(operand))).to.deep.equal({issues: [], header: true, size, reads});
      });
    }

    it(`${name}, a literal that is no number`, () => {
      for (const literal of ["'A'", "'5.5'", "'-5'"]) {
        expect(run(declaration(literal)).issues).to.deep.equal([`OCCURS, ${literal} is not an unsigned numeric constant`]);
      }
    });
  }

  it("STATICS, the table can be used", () => {
    const code = `STATICS: BEGIN OF t OCCURS k,
             d TYPE i,
             BEGIN OF sub,
               e TYPE i,
             END OF sub,
           END OF t.
  t-sub-e = 2.
  APPEND t.
  LOOP AT t WHERE d = 1.
  ENDLOOP.`;
    expect(run(code)).to.deep.equal({issues: [], header: true, size: 5, reads: ["k"]});
    expect(run(code + " t-nope = 2.").issues.length).to.equal(1);
  });
});
