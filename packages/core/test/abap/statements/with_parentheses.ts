import {expect} from "chai";
import {Config} from "../../../src/config";
import {Version} from "../../../src/version";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import * as Statements from "../../../src/abap/2_statements/statements";
import {parse, statementExpectFail, statementType} from "../_utils";

const select = "SELECT f FROM ztab";
const main = "SELECT f FROM +c INTO TABLE @DATA(tab).";
// "#" is a select
const cte = (query: string) => `WITH +c AS ( ${query} ) ${main}`.replace(/#/g, select);

statementType([
  "( # )",
  "( ( # ) )",
  "( ( ( # ) ) )",
  "( # ) UNION ( # )",
  "( # ) UNION #",
  "( # ) UNION ALL #",
  "( # ) UNION DISTINCT ( # ) INTERSECT DISTINCT #",
  "( # ) EXCEPT DISTINCT #",
  "( # UNION # ) EXCEPT #",
  "( # UNION # ) EXCEPT ( # UNION # )",
  "( ( # ) UNION ( # ) )",
  "( ( # UNION # ) EXCEPT # ) INTERSECT #",
  "( ( # UNION ( # EXCEPT # ) ) )",
  "( SELECT FROM ztab FIELDS f )",
  "( SELECT FROM ztab FIELDS f WHERE f = @v ) UNION SELECT FROM ztab FIELDS f",
  "( SELECT DISTINCT f FROM ztab ) UNION #",
  "( SELECT * FROM ztab )",
  "( SELECT f, MAX( g ) AS m FROM ztab GROUP BY f HAVING COUNT( * ) > 1 )",
  "( # WHERE f IN ( ( # ) UNION # ) )",
  "( # ORDER BY f )",
  "( # ORDER BY PRIMARY KEY )",
  "( # ORDER BY f UP TO 1 ROWS )",
  "( # ORDER BY f UP TO 1 ROWS OFFSET 1 )",
  "( ( # ORDER BY f UP TO 1 ROWS ) )",
  "( # %_HINTS HDB 'X' ) UNION #",
].map(cte), "WITH, a query that starts with a parenthesis", Statements.With);

statementType([
  "WITH +c( a, b ) AS ( ( SELECT f, g FROM ztab ) UNION ( SELECT f, g FROM ztab ) ) SELECT a FROM +c INTO TABLE @DATA(tab).",
  "WITH +c AS ( ( SELECT f FROM ztab ) ), +d AS ( ( SELECT f FROM +c ) EXCEPT SELECT f FROM ztab ) SELECT f FROM +d INTO TABLE @DATA(tab).",
  "WITH +c AS ( ( SELECT f FROM ztab ) ) WITH ASSOCIATIONS ( \\zassoc AS x ) " + main,
], "WITH, a query that starts with a parenthesis, whole statement", Statements.With);

statementType([
  "WITH +c AS ( ( SELECT f FROM ztab ) UNION SELECT f FROM ztab ) SELECT f FROM +c INTO @DATA(v).",
], "WITH, a query that starts with a parenthesis, loop", Statements.WithLoop);

statementExpectFail([
  "( )",
  "( # ) #",
  "( # ) UNION",
  "( # ) EXCEPT ALL #",
  "( # ) WHERE f = 'X'",
  "( # ) GROUP BY f",
  "( # ) ORDER BY f",
  "( # ) ORDER BY f UP TO 1 ROWS",
  "( # ) UP TO 1 ROWS",
  "( # UP TO 1 ROWS )",
  "( # ) UNION ( # ) ORDER BY f",
  "( # ORDER BY f UP TO 1 ROWS ) UNION ( # )",
  "( # INTO TABLE @DATA(x) )",
].map(cte).concat([
  "WITH +c AS ( ( SELECT f FROM ztab ) ) ( SELECT f FROM +c ) INTO TABLE @DATA(tab).",
]), "WITH, parentheses");

describe("WITH, a query that starts with a parenthesis, tree", () => {

  function parseQuery(query: string) {
    const statement = parse(cte(query), Config.getDefault(Version.v758)).getStatements()[0];
    expect(statement.get()).to.be.instanceof(Statements.With);
    return statement.findDirectExpression(Expressions.SelectCTE)!;
  }

  it("the first select is in a group, like the ones behind UNION", () => {
    const groups = parseQuery("( # ) UNION ( # )").findDirectExpressions(Expressions.SQLSetOpGroup);
    expect(groups.map(g => g.concatTokens())).to.deep.equal([`( ${select} )`, `( ${select} )`]);
  });

  it("ORDER BY in parentheses", () => {
    const query = parseQuery("( # ORDER BY f )");
    const inner = query.findDirectExpression(Expressions.SelectCTE);
    expect(inner?.findDirectExpression(Expressions.SQLOrderBy)).to.not.equal(undefined);
  });

  it("many levels are parsed fast", () => {
    parseQuery("( ".repeat(12) + "#" + " )".repeat(12));
    parseQuery("( ".repeat(12) + "# ORDER BY f" + " )".repeat(12));
  }).timeout(1000);

});
