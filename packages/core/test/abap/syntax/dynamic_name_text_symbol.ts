import {expect} from "chai";
import {runProgram} from "./syntax";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {Dynamic, FieldChain, TextElement} from "../../../src/abap/2_statements/expressions";

function build(statement: string): string {
  return `
TYPES: BEGIN OF ty_row,
         abc TYPE c LENGTH 3,
         num TYPE i,
       END OF ty_row.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(row) TYPE ty_row.
    CLASS-METHODS ref RETURNING VALUE(row) TYPE REF TO ty_row.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD ref.
  ENDMETHOD.
ENDCLASS.
DATA tab TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE SORTED KEY sec COMPONENTS num.
DATA row TYPE ty_row.
DATA num TYPE i.
DATA str TYPE string.
DATA ref TYPE REF TO ty_row.
DATA obj TYPE REF TO object.
DATA data TYPE REF TO data.
DATA strs TYPE STANDARD TABLE OF string.
DATA flights TYPE STANDARD TABLE OF voided.
DATA flight TYPE voided.
DATA ole TYPE voided.
FIELD-SYMBOLS <any> TYPE any.
${statement}`;
}

function run(statement: string): string[] {
  return runProgram(build(statement)).map(i => i.getMessage());
}

function lastStatement(statement: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", build(statement))).parse();
  const statements = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
  expect(statements.some(s => s.get() instanceof Unknown)).to.equal(false);
  return statements[statements.length - 1];
}

describe("syntax.ts, a text symbol as a name, (text-001)", () => {

  const fine = [
    "PERFORM (text-001) IN PROGRAM zfoo.",
    "PERFORM (TEXT-abc) IN PROGRAM (text-002) IF FOUND.",
    "ASSIGN (text-001) TO <any>.",
    "ASSIGN (text-001)=>(text-002) TO <any>.",
    "ASSIGN lcl=>(text-002) TO <any>.",
    "ASSIGN ref->(text-002) TO <any>.",
    "ASSIGN TABLE FIELD (text-001) TO <any>.",
    "ASSIGN row TO <any> CASTING TYPE (text-001).",
    "SORT tab BY (text-001) DESCENDING num.",
    "SORT tab BY ('NUM') (text-001).",
    "CALL METHOD (text-001)=>foo.",
    "CALL METHOD (text-001)=>(text-002).",
    "CALL METHOD lcl=>(text-002).",
    "CALL METHOD obj->(text-002).",
    "CREATE OBJECT obj TYPE (text-001).",
    "CREATE DATA data TYPE (text-001).",
    "CREATE DATA data TYPE TABLE OF (text-001).",
    "CREATE DATA data TYPE SORTED TABLE OF (text-001) WITH UNIQUE KEY (strs).",
    "SUBMIT (text-001) AND RETURN.",
    "LOOP AT tab INTO row WHERE (text-001). ENDLOOP.",
    "LOOP AT tab INTO row USING KEY (text-001). ENDLOOP.",
    "LOOP AT tab INTO row. AT NEW (text-001). ENDAT. ENDLOOP.",
    "READ TABLE tab INTO row WITH KEY (text-001) = 1.",
    "READ TABLE tab INTO row WITH KEY (text-001) COMPONENTS num = 1.",
    "READ TABLE tab INTO row INDEX 1 COMPARING (text-001) TRANSPORTING (text-002).",
    "MODIFY tab FROM row TRANSPORTING (text-001) WHERE num = 1.",
    "DELETE tab WHERE (text-001).",
    "DELETE ADJACENT DUPLICATES FROM tab COMPARING (text-001).",
    "APPEND LINES OF tab USING KEY (text-001) TO tab.",
    "row = tab[ (text-001) = 1 ].",
    "tab = VALUE #( FOR w IN tab USING KEY (text-001) ( w ) ).",
    "SELECT * FROM (text-001) INTO TABLE flights.",
    "SELECT (text-001) FROM voided INTO TABLE flights.",
    "SELECT * FROM voided INTO TABLE flights WHERE (text-001) ORDER BY (text-002).",
    "SELECT carrid FROM voided INTO TABLE flights GROUP BY (text-001) HAVING (text-002).",
    "UPDATE voided SET (text-001) WHERE (text-002).",
    "MODIFY (text-001) FROM flight.",
    "DELETE FROM (text-001).",
    "COMMIT CONNECTION (text-001).",
    "CONVERT KEY OF (text-001) FROM row TO num.",
    "CALL TRANSFORMATION (text-001) SOURCE a = num RESULT XML str.",
    "MESSAGE ID text-001 TYPE 'I' NUMBER '001' WITH (text-002).",
    "WRITE (text-001) TO row-abc.",
    // a component that is found at runtime
    "row-(text-001) = 1.",
    "num = row-(text-001).",
    "ref->(text-001) = 1.",
    "num = ref->(text-001).",
    "num = tab[ 1 ]-(text-001).",
    "num = lcl=>get( )-(text-001).",
    "num = lcl=>ref( )->(text-001).",
    "num = CAST ty_row( data )->(text-001).",
    "row = row-(text-001).",
    "CLEAR row-(text-001).",
    // the name without parentheses
    "SET PROPERTY OF ole text-001 = text-002.",
  ];
  for (const statement of fine) {
    it("fine: " + statement, () => {
      lastStatement(statement);
      expect(run(statement)).to.deep.equal([]);
    });
  }

  it("fine: a component of a structure text, its name does not have three characters", () => {
    const text = "DATA: BEGIN OF text, name TYPE string, id TYPE string, END OF text.\n";
    expect(run(text + "PERFORM (text-name) IN PROGRAM (text-id).")).to.deep.equal([]);
    expect(run(text + "num = row-(text-name).")).to.deep.equal([]);
  });

  // a text symbol has no components, and no offset or length
  const unknown = ["text", "text-abcd", "text-ab", "text-abc-d", "text-001+0(3)", "text->abc"];
  for (const name of unknown) {
    it("not a text symbol: " + name, () => {
      expect(run(`PERFORM (${name}) IN PROGRAM zfoo.`)).to.deep.equal(['"text" not found, findTop']);
      expect(run(`num = row-(${name}).`)).to.deep.equal(['"text" not found, findTop']);
    });
  }

  it("the text symbol is an expression of its own", () => {
    const perform = lastStatement("PERFORM (text-001) IN PROGRAM zfoo.").findFirstExpression(Dynamic);
    expect(perform?.findDirectExpression(TextElement)?.concatTokens()).to.equal("text-001");
    expect(perform?.findDirectExpression(FieldChain)).to.equal(undefined);

    const component = lastStatement("CLEAR row-(text-001).").findFirstExpression(TextElement);
    expect(component?.concatTokens()).to.equal("text-001");

    const field = lastStatement("PERFORM (text-name) IN PROGRAM zfoo.").findFirstExpression(Dynamic);
    expect(field?.findDirectExpression(FieldChain)?.concatTokens()).to.equal("text-name");
    expect(field?.findDirectExpression(TextElement)).to.equal(undefined);
  });

});
