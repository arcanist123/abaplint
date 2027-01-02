import {expect} from "chai";
import {runProgram} from "./syntax";
import {statementVersionFail} from "../_utils";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ExpressionNode, StatementNode} from "../../../src/abap/nodes";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {For, InlineLoopDefinition, TableExpression} from "../../../src/abap/2_statements/expressions";
import {LanguageVersion, Release} from "../../../src/version";

function build(statement: string): string {
  return `
TYPES: BEGIN OF ty_row,
         a   TYPE i,
         key TYPE i,
         s   TYPE string,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY sec COMPONENTS a
  WITH NON-UNIQUE SORTED KEY key COMPONENTS a.
TYPES ty_strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
TYPES: BEGIN OF ty_nest,
         cond TYPE string,
         tab  TYPE ty_tab,
       END OF ty_nest.
DATA tab TYPE ty_tab.
DATA nest TYPE STANDARD TABLE OF ty_nest WITH EMPTY KEY.
DATA row TYPE ty_row.
DATA name TYPE string.
DATA c10 TYPE c LENGTH 10.
DATA struc TYPE ty_nest.
DATA num TYPE i.
DATA conds TYPE ty_strings.
DATA header TYPE TABLE OF string WITH HEADER LINE.
DATA ref TYPE REF TO string.
DATA rows TYPE REF TO ty_row.
CONSTANTS const TYPE c LENGTH 3 VALUE 'SEC'.
FIELD-SYMBOLS <str> TYPE string.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <row> TYPE ty_row.
${statement}`;
}

function run(statement: string): string[] {
  return runProgram(build(statement)).map(i => i.getMessage());
}

function parse(statement: string): StatementNode {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", build(statement))).parse();
  const statements = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
  return statements[statements.length - 1];
}

function children(node: ExpressionNode | undefined): string[] {
  return (node?.getChildren() || []).map(c => (c instanceof ExpressionNode ? c.get().constructor.name + " " : "") + c.concatTokens());
}

function charlike(name: string): string {
  return `"${name}" must be a character-like data object (data type C, N, D, T, or STRING)`;
}

function check(statements: string[], expected: string[]) {
  for (const s of statements) {
    it((expected.length === 0 ? "fine: " : "error: ") + s, () => {
      expect(parse(s).get()).to.not.be.instanceof(Unknown);
      expect(run(s)).to.deep.equal(expected);
    });
  }
}

function refused(statements: string[]) {
  for (const s of statements) {
    it("parser error: " + s, () => {
      expect(parse(s).get()).to.be.instanceof(Unknown);
    });
  }
}

const names = ["name", "'SEC'", "`SEC`", "const", "c10", "struc-cond", "ref->*", "<str>", "<any>", "header"];

describe("syntax.ts, a dynamic key name in a table expression, itab[ KEY (name) ... ]", () => {

  check(names.map(n => `row = tab[ KEY (${n}) a = 1 ].`), []);

  check([
    "row = tab[ KEY (name) COMPONENTS a = 1 ].",
    "row = tab[ TABLE KEY (name) a = 1 ].",
    "row = tab[ TABLE KEY (name) COMPONENTS a = 1 s = `a` ].",
    "row = tab[ KEY (name) INDEX 1 ].",
    "row = tab[ KEY (name) INDEX num + 1 ].",
    "row = tab[ KEY (name) (c10) = 1 ].",
    "row = tab[ KEY (name) COMPONENTS (c10) = 1 (struc-cond) = 2 ].",
    "row = tab[ KEY (name) a = 1 (c10) = 1 ].",
    "row = tab[ KEY (name) key = 1 ].",
    "row = tab[ KEY key (c10) = 1 ].",
    "row = tab[ KEY sec (c10) = 1 ].",
    "num = line_index( tab[ KEY (name) a = 1 ] ).",
    "num = boolc( line_exists( tab[ KEY (name) INDEX 1 ] ) ).",
    "ASSIGN tab[ KEY (name) a = 1 ] TO <row>.",
    "ASSIGN tab[ KEY (name) COMPONENTS a = 1 ]-s TO <str>.",
    "rows = REF #( tab[ KEY (name) a = 1 ] OPTIONAL ).",
    "row = VALUE #( tab[ KEY (name) a = 1 ] OPTIONAL ).",
    "row = VALUE #( tab[ KEY (name) a = 1 ] DEFAULT row ).",
    "row = nest[ cond = `a` ]-tab[ KEY (name) a = 1 ].",
    "row = tab[ KEY (name) a = tab[ KEY (c10) a = 1 ]-a ].",
    "tab[ KEY (name) a = 1 ]-s = `a`.",
    "tab[ KEY (name) INDEX 1 ]-s = `a`.",
    "tab[ KEY (name) a = 1 ] = row.",
    "CLEAR tab[ KEY (name) a = 1 ]-s.",
  ], []);

  check(["row = tab[ KEY (num) a = 1 ].", "row = tab[ KEY (num) INDEX 1 ]."], [charlike("num")]);
  check(["row = tab[ KEY (row) a = 1 ]."], [charlike("row")]);
  check(["row = tab[ KEY (conds) a = 1 ]."], [charlike("conds")]);
  check([
    "row = tab[ KEY (nope) a = 1 ].",
    "row = tab[ KEY (nope) INDEX 1 ].",
    "tab[ KEY (nope) a = 1 ]-s = `a`.",
    "ASSIGN tab[ KEY (nope) a = 1 ] TO <row>.",
  ], [`"nope" not found, findTop`]);
  check(["row = tab[ KEY (name) foo = 1 ]."], [`Component "foo" not found in structure`]);
  check(["num = line_index( tab[ KEY (name) INDEX 1 ] )."],
        ["line_index( ) requires a table expression with a key, not an index"]);

  refused([
    "row = tab[ KEY (name) ].",
    "row = tab[ KEY ( name ) a = 1 ].",
  ]);

  it("the type of the component is known", () => {
    expect(run("DATA(inline) = tab[ KEY (name) a = 1 ]-a.\nCLEAR inline-foo.")).to.have.lengthOf(1);
  });

  it("the tree", () => {
    expect(children(parse("row = tab[ KEY (name) COMPONENTS a = 1 ].").findFirstExpression(TableExpression))).to.deep.equal(
      ["[", "KEY", "Dynamic (name)", "COMPONENTS", "ComponentChainSimple a", "=", "Source 1", "]"]);
    expect(children(parse("row = tab[ KEY sec a = 1 ].").findFirstExpression(TableExpression))).to.deep.equal(
      ["[", "KEY", "SimpleName sec", "ComponentChainSimple a", "=", "Source 1", "]"]);
  });

});

describe("syntax.ts, a dynamic condition in FOR, WHERE (name)", () => {

  check(names.map(n => `tab = VALUE #( FOR x IN tab WHERE (${n}) ( x ) ).`), []);

  check([
    "tab = VALUE #( FOR x IN tab WHERE ( (conds) ) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE ( (conds)) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE ( (header[]) ) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE ( a = 1 ) ( x ) ).",
    "tab = VALUE #( FOR x IN tab FROM 1 TO 2 WHERE (name) ( x ) ).",
    "tab = VALUE #( FOR x IN tab STEP 1 WHERE (name) ( x ) ).",
    "tab = VALUE #( FOR x IN tab USING KEY sec WHERE (name) ( x ) ).",
    "tab = VALUE #( FOR x IN tab USING KEY (c10) FROM 1 INDEX INTO i WHERE (name) ( x ) ).",
    "tab = VALUE #( FOR <x> IN tab WHERE (name) ( <x> ) ).",
    "tab = VALUE #( FOR x IN tab WHERE (name) LET y = x-a IN ( a = y ) ).",
    "tab = VALUE #( FOR x IN tab WHERE (name) a = 1 ( s = `b` ) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE (name) ( LINES OF tab ) ).",
    "tab = VALUE #( FOR x IN nest FOR y IN x-tab WHERE (x-cond) ( y ) ).",
    "tab = VALUE #( FOR x IN conds FOR y IN tab WHERE (x) ( y ) ).",
    "tab = VALUE #( LET cond = `a = 1` IN FOR x IN tab WHERE (cond) ( x ) ).",
    "DATA(data) = NEW ty_tab( FOR x IN tab WHERE (name) ( x ) ).",
    "num = REDUCE i( INIT sum = 0 FOR x IN tab WHERE (name) NEXT sum = sum + x-a ).",
    "num = REDUCE i( INIT sum = 0 FOR x IN tab WHERE ( (conds) ) NEXT sum = sum + x-a ).",
    "tab = VALUE #( FOR GROUPS OF x IN tab WHERE (name) GROUP BY x-a ( x ) ).",
    "tab = VALUE #( FOR GROUPS g OF x IN tab WHERE (name) GROUP BY ( a = x-a ) ( a = g-a ) ).",
    "tab = VALUE #( FOR GROUPS g OF x IN tab WHERE ( (conds) ) GROUP BY ( a = x-a ) ( a = g-a ) ).",
    "tab = VALUE #( FOR GROUPS g OF x IN tab GROUP BY x-a FOR y IN GROUP g WHERE ( a = 1 ) ( y ) ).",
  ], []);

  check(["tab = VALUE #( FOR x IN tab WHERE (num) ( x ) )."], [charlike("num")]);
  check(["tab = VALUE #( FOR x IN tab WHERE (conds) ( x ) )."], [charlike("conds")]);
  check(["tab = VALUE #( FOR GROUPS OF x IN tab WHERE (row) GROUP BY x-a ( x ) )."], [charlike("row")]);
  check([
    "tab = VALUE #( FOR x IN tab WHERE (nope) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE ( (nope) ) ( x ) ).",
    "tab = VALUE #( FOR GROUPS OF x IN tab WHERE (nope) GROUP BY x-a ( x ) ).",
  ], [`"nope" not found, findTop`]);
  // the row is not known in its own condition
  check(["tab = VALUE #( FOR x IN nest WHERE (x-cond) ( a = 1 ) )."], [`"x" not found, findTop`]);

  check([
    "tab = VALUE #( FOR GROUPS g OF x IN tab GROUP BY x-a FOR y IN GROUP g WHERE (name) ( y ) ).",
    "tab = VALUE #( FOR GROUPS g OF x IN tab GROUP BY x-a FOR y IN GROUP g WHERE ( (conds) ) ( y ) ).",
    "tab = VALUE #( FOR GROUPS g OF x IN tab GROUP BY x-a FOR GROUPS h OF y IN GROUP g WHERE (name) GROUP BY y-a ( a = h ) ).",
  ], ["A dynamic WHERE condition is not possible with IN GROUP"]);

  refused([
    "tab = VALUE #( FOR x IN tab WHERE ((conds)) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE ( ( (conds) ) ) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE ( conds ) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE (name) AND a = 1 ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE ( a = 1 AND (name) ) ( x ) ).",
    "tab = VALUE #( FOR x IN tab WHERE (name) FROM 1 ( x ) ).",
    "tab = FILTER #( tab USING KEY sec WHERE (name) ).",
  ]);

  // names of LET are only known inside of the constructor expression, and each name is reported once
  const local = "VALUE ty_tab( LET local = `SEC` IN FOR x IN tab $ ( x ) )";
  for (const addition of ["WHERE (local)", "WHERE ( (local) )", "USING KEY (local)"]) {
    const source = local.replace("$", addition);
    const statements = [
      `INSERT voided FROM TABLE @( ${source} ).`,
      `ASSIGN COMPONENT lines( ${source} ) OF STRUCTURE row TO <any>.`,
    ];
    check(statements, []);
  }
  check(["INSERT voided FROM TABLE @( VALUE ty_tab( FOR x IN tab WHERE (nope) ( x ) ) )."], [`"nope" not found, findTop`]);

  it("the tree", () => {
    const tree = (s: string) => children(parse(s).findFirstExpression(For));
    expect(tree("tab = VALUE #( FOR x IN tab WHERE (name) ( x ) ).")).to.deep.equal(
      ["FOR", "InlineLoopDefinition x IN tab", "WHERE", "Dynamic (name)"]);
    expect(tree("tab = VALUE #( FOR x IN tab WHERE ( (conds) ) ( x ) ).")).to.deep.equal(
      ["FOR", "InlineLoopDefinition x IN tab", "WHERE", "(", "Dynamic (conds)", ")"]);
    expect(tree("tab = VALUE #( FOR x IN tab WHERE ( a = 1 ) ( x ) ).")).to.deep.equal(
      ["FOR", "InlineLoopDefinition x IN tab", "WHERE", "(", "ComponentCond a = 1", ")"]);
    expect(tree("tab = VALUE #( FOR x IN tab WHERE (name) FOR y IN tab ( y ) ).")).to.have.lengthOf(4);
    expect(parse("tab = VALUE #( FOR x IN tab WHERE (name) ( x ) ).").findFirstExpression(InlineLoopDefinition)).to.not.equal(undefined);
  });

});

// the same restriction as for LOOP ... WHERE (name)
statementVersionFail([
  {abap: "tab = VALUE #( FOR x IN tab WHERE (name) ( x ) ).", rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "FOR with a dynamic condition, KeyUser restriction");
