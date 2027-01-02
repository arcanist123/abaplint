import {expect} from "chai";
import {getStatements} from "./_utils";
import {Release} from "../../src/version";
import {ExpressionNode} from "../../src/abap/nodes";
import * as Expressions from "../../src/abap/2_statements/expressions";
import {Unknown} from "../../src/abap/2_statements/statements/_statement";

// the SELECT list of a common table expression has the same fields as the one of a SELECT without WITH
const lists: string[][] = [
  ["@sy-uname AS u"],
  ["f", "@sy-uname AS u"],
  ["@sy-uname AS u", "f"],
  ["f", "@sy-uname AS u", "n"],
  ["f", "@sy-uname"],
  ["f", "@struc-a-b AS u", "@struc-c AS v"],
  ["f", "@me->attr AS u"],
  ["f", "@me->struc-comp AS u"],
  ["f", "@lcl=>const AS u"],
  ["f", "@lcl=>struc-comp AS u"],
  ["f", "@lif~x AS u"],
  ["f", "@ref->comp AS u"],
  ["f", "@ref->a-b AS u"],
  ["f", "@<fs>-comp AS u"],
  ["f", "@<fs>-a-b AS u"],
  ["f", "@/foo/struc-comp AS u"],
  ["f", "@( struc-comp ) AS u"],
  ["f", "( @struc-comp ) AS u"],
  ["f", "@sy-index + 1 AS u"],
  ["f", "n - @struc-comp AS u"],
  ["f", "n - @struc-comp + @sy-index AS u", "@struc-comp AS v"],
  ["f", "@struc-comp - n AS u"],
  ["f", "@struc-comp - @struc-comp AS u"],
  ["f", "- @struc-comp AS u"],
  ["f", "-n AS u"],
  ["-n AS u", "f"],
  ["f", "- n AS u"],
  ["f", "1 AS u", "-1 AS v"],
  ["f && @struc-comp AS u"],
  ["@struc-comp && f AS u", "n"],
  ["abs( @struc-comp ) AS u", "@struc-comp AS v"],
  ["f", "coalesce( f, @struc-comp ) AS u"],
  ["f", "CAST( @struc-comp AS CHAR( 11 ) ) AS u"],
  ["f", "CASE f WHEN @struc-comp THEN @sy-uname ELSE @struc-c END AS u", "@struc-comp AS v"],
  ["f", "MAX( n ) - @struc-comp AS u"],
  ["t~f", "@struc-comp AS u", "t~n"],
  ["t~*", "@struc-comp AS u"],
];

const positions = [
  "WITH +c AS ( SELECT $LIST FROM ztab AS t ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT DISTINCT $LIST FROM ztab AS t ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT FROM ztab AS t FIELDS $LIST WHERE n = 1 ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT * FROM ztab UNION SELECT $LIST FROM ztab AS t ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT * FROM ztab UNION SELECT FROM ztab AS t FIELDS $LIST ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT * FROM ztab ), +d AS ( SELECT $LIST FROM +c AS t ) SELECT * FROM +d INTO TABLE @tab.",
  "WITH +c AS ( SELECT * FROM ztab ) SELECT $LIST FROM +c AS t INTO TABLE @tab.",
  "SELECT $LIST FROM ztab AS t INTO TABLE @tab.",
];

/** the fields of the only list that is not "*" */
function findList(abap: string): ExpressionNode {
  const statement = getStatements(abap, Release.v816)[0];
  expect(statement.get()).to.not.be.instanceof(Unknown);
  const found = statement.findAllExpressionsMulti([Expressions.SQLFieldList, Expressions.SQLFieldListLoopGreedy])
    .filter(l => l.concatTokens() !== "*");
  expect(found.length).to.equal(1);
  return found[0];
}

describe("the SELECT list of a common table expression", () => {
  for (const position of positions) {
    it(position, () => {
      for (const list of lists) {
        const fields = findList(position.replace("$LIST", list.join(", "))).findDirectExpressions(Expressions.SQLField);
        expect(fields.map(f => f.concatTokens())).to.deep.equal(list);
      }
    });
  }

  it("the comma touches the parenthesis", () => {
    const list = findList("WITH +c AS ( SELECT f,( n ) AS u, @sy-uname AS v FROM ztab ) SELECT * FROM +c INTO TABLE @tab.");
    expect(list.concatTokens()).to.equal("f,( n ) AS u, @sy-uname AS v");
    expect(list.findDirectExpressions(Expressions.SQLAsName).map(a => a.concatTokens())).to.deep.equal(["u"]);
  });
});
