import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

// "#" is a select with a host variable, "!" one without
function registry(statement: string) {
  const code = statement.replace(/#/g, "SELECT f FROM voided WHERE f = @lv_f").replace(/!/g, "SELECT f FROM voided");
  const abap = `REPORT zfoo.\nDATA lv_f TYPE c LENGTH 10.\n${code}`;
  return new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
}

function issues(statement: string): string[] {
  return registry(statement).findIssues()
    .filter(i => ["check_syntax", "parser_error"].includes(i.getKey())).map(i => i.getMessage());
}

function reads(statement: string): number {
  const reg = registry(statement);
  const count = (node: ISpaghettiScopeNode): number => node.getData().references
    .filter(r => r.referenceType === ReferenceType.DataReadReference && r.position.getName().toLowerCase() === "lv_f").length
    + node.getChildren().reduce((sum, c) => sum + count(c), 0);
  return count(new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti.getTop());
}

const main = " SELECT f FROM +c INTO TABLE @DATA(tab).";

describe("syntax.ts, WITH, a query that starts with a parenthesis", () => {

  const valid: [string, number][] = [
    ["( # )", 1],
    ["( ( # ) )", 1],
    ["( # ) UNION ( # )", 2],
    ["( # UNION # ) EXCEPT #", 3],
    ["( ( # UNION # ) EXCEPT # ) INTERSECT #", 4],
    ["( # ORDER BY f UP TO 1 ROWS )", 1],
    ["( ( # ORDER BY f ) )", 1],
    ["( SELECT f, @lv_f AS g FROM voided )", 1],
    ["( SELECT FROM voided FIELDS f WHERE f IN ( ( # ) UNION ! ) )", 1],
  ];

  for (const [query, expected] of valid) {
    it(`${query}, the host variables are read`, () => {
      expect(issues(`WITH +c AS ( ${query} )${main}`)).to.deep.equal([]);
      expect(reads(`WITH +c AS ( ${query} )${main}`)).to.equal(expected);
    });
  }

  for (const statement of [
    "WITH +c( a, b ) AS ( ( SELECT f, g FROM voided ) UNION ( SELECT f, g FROM voided ) ) SELECT a, b FROM +c INTO TABLE @DATA(tab).",
    "WITH +c AS ( ( ! ) ), +d AS ( ( SELECT f FROM +c ) EXCEPT ! ) SELECT f FROM +d INTO TABLE @DATA(tab).",
    "WITH +c AS ( ( ! ) UNION ! ) SELECT f FROM +c INTO @lv_f. ENDWITH.",
    `WITH +c AS ( ( SELECT f AS g FROM voided ) UNION ( ! ) ) SELECT g FROM +c INTO TABLE @DATA(tab).
LOOP AT tab INTO DATA(row).
  WRITE row-g.
ENDLOOP.`,
  ]) {
    it(`ok, ${statement}`, () => {
      expect(issues(statement)).to.deep.equal([]);
    });
  }

  for (const query of [
    "( SELECT f FROM voided WHERE f = @nope )",
    "( SELECT f FROM voided WHERE f = @nope ) UNION !",
    "( ! ) UNION ( SELECT f FROM voided WHERE f = @nope )",
    "( ! UNION SELECT f FROM voided WHERE f = @nope ) EXCEPT !",
    "( ( SELECT f FROM voided WHERE f = @nope ) )",
    "( SELECT f FROM voided WHERE f = @nope ORDER BY f )",
    "( SELECT f, @nope AS g FROM voided )",
  ]) {
    it(`error, ${query}`, () => {
      expect(issues(`WITH +c AS ( ${query} )${main}`)).to.deep.equal([`"nope" not found, findTop`]);
    });

    it(`error in a loop, ${query}`, () => {
      expect(issues(`WITH +c AS ( ${query} ) SELECT f FROM +c INTO @lv_f. ENDWITH.`)).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

});
