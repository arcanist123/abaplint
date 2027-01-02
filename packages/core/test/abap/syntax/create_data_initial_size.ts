import {expect} from "chai";
import {runProgram} from "./syntax";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {CreateData} from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";

function build(statement: string): string {
  return `
TYPES: BEGIN OF ty_row,
         foo     TYPE i,
         initial TYPE i,
         size    TYPE i,
         BEGIN OF struc,
           comp    TYPE i,
           initial TYPE i,
         END OF struc,
       END OF ty_row.
DATA row TYPE ty_row.
DATA number TYPE i.
DATA names TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA name TYPE string.
DATA ref TYPE REF TO data.
${statement}`;
}

function run(statement: string): string[] {
  return runProgram(build(statement)).map(i => i.getMessage());
}

/** the key components and the sources of the statement */
function parse(statement: string): {components: string[], sources: string[]} {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "REPORT zfoo.\n" + build(statement))).parse();
  const statements = (reg.getFirstObject() as ABAPObject).getMainABAPFile()!.getStatements();
  const found = statements.filter(s => s.get() instanceof CreateData);
  expect(found.length).to.equal(1);
  return {
    components: found[0].findDirectExpressionsMulti([Expressions.Field, Expressions.SubstructureComponent]).map(e => e.concatTokens()),
    sources: found[0].findDirectExpressions(Expressions.Source).map(e => e.concatTokens()),
  };
}

describe("syntax.ts, INITIAL SIZE and the key in CREATE DATA", () => {

  const types = ["TYPE SORTED TABLE OF ty_row", "TYPE HASHED TABLE OF (name)", "LIKE SORTED TABLE OF row", "LIKE HASHED TABLE OF row"];
  const keys = ["UNIQUE KEY foo", "UNIQUE KEY size initial", "UNIQUE KEY struc-comp foo", "UNIQUE KEY (names)"];

  for (const type of types) {
    for (const key of keys) {
      for (const additions of [`INITIAL SIZE $SIZE WITH ${key}`, `WITH ${key} INITIAL SIZE $SIZE`]) {
        const statement = `CREATE DATA ref ${type} ${additions}.`;
        it(statement, () => {
          expect(parse(statement.replace("$SIZE", "number")).sources).to.include("number");
          expect(run(statement.replace("$SIZE", "number"))).to.deep.equal([]);
          expect(run(statement.replace("$SIZE", "unknown"))).to.deep.equal([`"unknown" not found, findTop`]);
        });
      }
    }
  }

  it("unknown table with the components of the key", () => {
    expect(run("CREATE DATA ref TYPE TABLE OF ty_row INITIAL SIZE 5 WITH KEY (unknown).")).to.deep.equal([`"unknown" not found, findTop`]);
  });

  const nodes = [
    {abap: "INITIAL SIZE number WITH KEY foo size", components: ["foo", "size"], sources: ["number"]},
    {abap: "WITH KEY foo size INITIAL SIZE number", components: ["foo", "size"], sources: ["number"]},
    {abap: "WITH KEY foo initial INITIAL SIZE number", components: ["foo", "initial"], sources: ["number"]},
    {abap: "WITH KEY size initial", components: ["size", "initial"], sources: []},
    {abap: "WITH NON-UNIQUE KEY struc-comp", components: ["struc-comp"], sources: []},
    {abap: "WITH KEY foo struc-comp size", components: ["foo", "struc-comp", "size"], sources: []},
    {abap: "WITH KEY struc-initial INITIAL SIZE number", components: ["struc-initial"], sources: ["number"]},
    {abap: "INITIAL SIZE number WITH KEY struc-comp struc-initial", components: ["struc-comp", "struc-initial"], sources: ["number"]},
    {abap: "INITIAL SIZE number WITH DEFAULT KEY", components: [], sources: ["number"]},
  ];
  for (const n of nodes) {
    it("nodes, " + n.abap, () => {
      const statement = `CREATE DATA ref TYPE STANDARD TABLE OF ty_row ${n.abap}.`;
      expect(parse(statement)).to.deep.equal({components: n.components, sources: n.sources});
      expect(run(statement)).to.deep.equal([]);
    });
  }

});
