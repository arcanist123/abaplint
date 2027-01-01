import {expect} from "chai";
import {getStatements} from "./_utils";
import * as Expressions from "../../src/abap/2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../../src/abap/nodes";

/** the expressions that only hold an expression of the same class */
function findDoubled(node: StatementNode | ExpressionNode | TokenNode): string[] {
  const ret: string[] = [];
  const children = node.getChildren();
  for (const child of children) {
    if (children.length === 1 && node instanceof ExpressionNode && child.get().constructor === node.get().constructor) {
      ret.push(node.get().constructor.name);
    }
    ret.push(...findDoubled(child as ExpressionNode | TokenNode));
  }
  return ret;
}

describe("SELECT list with one field, AST", () => {

  const fields = ["f", "ztab~f", "*", "f AS u", "COUNT( * )", "MAX( n ) AS u", "@var AS u", "@struc-comp AS u", "@( var ) AS u",
    "(dyn)", "n + 1 AS u", "'abc' AS u", "CASE WHEN n = 1 THEN 'A' END AS u"];
  const statements = [
    "SELECT $ FROM ztab INTO TABLE @tab.",
    "SELECT SINGLE $ FROM ztab INTO @row.",
    "SELECT FROM ztab FIELDS $ INTO TABLE @tab.",
    "SELECT FROM ztab FIELDS $.",
    "SELECT FROM ztab FIELDS DISTINCT $.",
    "SELECT $ FROM ztab UNION SELECT $ FROM ztab INTO TABLE @tab.",
    "WITH +a AS ( SELECT FROM ztab FIELDS $ ) SELECT * FROM +a INTO TABLE @tab.",
    "SELECT f FROM ztab WHERE n IN ( SELECT $ FROM ztab ) INTO TABLE @tab.",
    "INSERT ztab FROM ( SELECT FROM ztab FIELDS $ ).",
    "OPEN CURSOR @cu FOR SELECT FROM ztab FIELDS $.",
  ];

  for (const statement of statements) {
    it(statement, () => {
      for (const field of fields) {
        const code = statement.split("$").join(field);
        const nodes = getStatements(code);
        expect(nodes.length).to.equal(1, code);
        expect(nodes[0].findFirstExpression(Expressions.SQLFieldList)).to.not.equal(undefined, code);
        expect(findDoubled(nodes[0])).to.deep.equal([], code);
      }
    });
  }

  it("the clauses are direct children of the SELECT", () => {
    const select = getStatements("SELECT FROM ztab FIELDS f.")[0].findFirstExpression(Expressions.Select);
    const fieldList = select?.findDirectExpression(Expressions.SQLFields)?.findDirectExpression(Expressions.SQLFieldList);
    expect(select?.findDirectExpression(Expressions.SQLFrom)?.concatTokens()).to.equal("FROM ztab");
    expect(fieldList?.findDirectExpression(Expressions.SQLField)?.concatTokens()).to.equal("f");
  });

});
