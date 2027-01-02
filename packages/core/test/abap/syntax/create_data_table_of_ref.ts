import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {CreateData} from "../../../src/abap/2_statements/statements";

const declarations = `REPORT zfoo.
TYPES: BEGIN OF ty_row,
         foo TYPE i,
       END OF ty_row.
TYPES ref TYPE i.
INTERFACE lif_foo.
ENDINTERFACE.
CLASS lcl_foo DEFINITION.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
ENDCLASS.
DATA name TYPE string.
DATA result TYPE REF TO data.
START-OF-SELECTION.
`;

/** the findings, and the references of the last statement, which has to be a CREATE DATA */
function run(statement: string): {issues: string[], references: string[]} {
  const abap = declarations + statement;
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const statements = obj.getMainABAPFile()!.getStatements();
  const last = statements[statements.length - 1];
  expect(last.get()).to.be.instanceof(CreateData);

  const {issues, spaghetti} = new SyntaxLogic(reg, obj).run();
  const references: string[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    for (const r of node.getData().references) {
      if (r.position.getStart().getRow() === last.getFirstToken().getRow()) {
        references.push(`${r.position.getName()}, ${r.referenceType}, ${r.resolved?.constructor.name}, ${r.resolved?.getStart().getRow()}`);
      }
    }
    node.getChildren().forEach(collect);
  };
  collect(spaghetti.getTop());
  return {issues: issues.map(i => i.getMessage()), references};
}

describe("syntax.ts, CREATE DATA with a table of references", () => {

  const kinds = [
    "STANDARD TABLE OF REF TO $",
    "SORTED TABLE OF REF TO $ WITH UNIQUE KEY table_line",
    "HASHED TABLE OF REF TO $ WITH UNIQUE KEY table_line",
  ];

  const rows = [
    {row: "data", reference: undefined},
    {row: "ty_row", reference: "ty_row, Type, TypedIdentifier, 2"},
    {row: "lcl_foo", reference: "lcl_foo, Type, ClassDefinition, 8"},
    {row: "lif_foo", reference: "lif_foo, Type, InterfaceDefinition, 6"},
    {row: "(name)", reference: "name, Read From, TypedIdentifier, 12"},
    {row: "zcl_unknown", reference: "zcl_unknown, Type, TypedIdentifier, 15"},
  ];

  for (const {row, reference} of rows) {
    // the kind of the table makes no difference
    for (const kind of ["TABLE OF REF TO $", ...kinds]) {
      const statement = `CREATE DATA result TYPE ${kind.replace("$", row)}.`;
      it(statement, () => {
        const {issues, references} = run(statement);
        expect(issues).to.deep.equal([]);
        expect(references.sort()).to.deep.equal(["result, Write To, TypedIdentifier, 13"].concat(reference ?? []).sort());
      });
    }
  }

  for (const kind of kinds) {
    const statement = `CREATE DATA result TYPE ${kind.replace("$", "(unknown)")}.`;
    it(statement, () => {
      expect(run(statement).issues).to.deep.equal([`"unknown" not found, findTop`]);
    });
  }

  it("a type with the name ref is not the addition", () => {
    const {issues, references} = run("CREATE DATA result TYPE STANDARD TABLE OF ref WITH DEFAULT KEY.");
    expect(issues).to.deep.equal([]);
    expect(references).to.include("ref, Type, TypedIdentifier, 5");
  });

});
