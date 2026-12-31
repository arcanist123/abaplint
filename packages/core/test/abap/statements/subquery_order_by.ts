import {expect} from "chai";
import {Config} from "../../../src/config";
import {Version} from "../../../src/version";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import * as Statements from "../../../src/abap/2_statements/statements";
import {parse, statementExpectFail, statementType} from "../_utils";

// "#" is a select, "!" one with ORDER BY and UP TO
const expand = (code: string) => code.replace(/!/g, "# ORDER BY f UP TO 1 ROWS").replace(/#/g, "SELECT f FROM ztab");
const where = (condition: string) => expand(`# WHERE ${condition} INTO TABLE @DATA(tab).`);

const conditions = [
  "f IN ( # ORDER BY f )",
  "f IN ( ! )",
  "f NOT IN ( ! )",
  "f IN ( ! OFFSET 1 )",
  "f IN ( # ORDER BY f UP TO @n ROWS OFFSET @o )",
  "f IN ( # ORDER BY f UP TO @( n + 1 ) ROWS OFFSET @( o + 1 ) )",
  "f IN ( # ORDER BY f UP TO @s-n ROWS )",
  "EXISTS ( ! )",
  "NOT EXISTS ( ! )",
  "EXISTS ( SELECT * FROM ztab ORDER BY PRIMARY KEY UP TO 1 ROWS )",
  "f = ( ! )",
  "f > ( ! OFFSET 1 )",
  "f = ALL ( ! )",
  "f = ANY ( ! )",
  "f = SOME ( ! )",
  "f IN ( ( # ORDER BY f ) )",
  "f IN ( ( ( ! ) ) )",
  "EXISTS ( ( ! ) )",
  "f = ALL ( ( ! ) )",
  "f IN ( # ORDER BY f, g )",
  "f IN ( # ORDER BY f ASCENDING, g DESCENDING UP TO 1 ROWS )",
  "f IN ( # ORDER BY f DESCENDING NULLS FIRST )",
  "f IN ( # ORDER BY ztab~g )",
  "f IN ( # ORDER BY g + 1 )",
  "f IN ( # ORDER BY (name) UP TO 1 ROWS )",
  "f IN ( SELECT f AS x FROM ztab ORDER BY x UP TO 1 ROWS )",
  "f IN ( SELECT DISTINCT f FROM ztab ORDER BY f )",
  "f IN ( # WHERE g = 1 GROUP BY f HAVING COUNT( * ) > 1 ORDER BY f UP TO 1 ROWS )",
  "f IN ( SELECT FROM ztab FIELDS f WHERE g = 1 ORDER BY f UP TO 1 ROWS OFFSET 1 )",
  "f IN ( SELECT a~f FROM ztab AS a INNER JOIN zother AS b ON a~f = b~f ORDER BY a~f UP TO 1 ROWS )",
  "f IN ( ! %_HINTS HDB 'X' )",
  "f IN ( # WHERE f IN ( ! ) ORDER BY f )",
  "( f IN ( ! ) OR EXISTS ( ! ) ) AND NOT f IN ( # )",
];

statementType(conditions.map(where), "subquery with ORDER BY", Statements.Select);

statementType([
  "# GROUP BY f HAVING f IN ( ! ) INTO TABLE @DATA(tab).",
  "# WHERE f IN ( ! ) ORDER BY f INTO TABLE @DATA(tab) UP TO 5 ROWS OFFSET 1.",
  "# WHERE f IN ( ! ) UNION # WHERE EXISTS ( ! ) INTO TABLE @DATA(tab).",
  "SELECT SINGLE f FROM ztab WHERE f IN ( ! ) INTO @DATA(row).",
  "SELECT COUNT( * ) FROM ztab WHERE f IN ( # GROUP BY f ORDER BY f ) INTO @DATA(count).",
].map(expand), "subquery with ORDER BY, SELECT", Statements.Select);

statementType([
  "# WHERE f IN ( ! ) INTO @DATA(row).",
  "# WHERE f IN ( SELECT MAX( f ) AS m FROM ztab GROUP BY g ORDER BY m ) INTO @DATA(row).",
  "# WHERE EXISTS ( SELECT MAX( f ) AS m FROM ztab ORDER BY m ) INTO @DATA(row).",
].map(expand), "subquery with ORDER BY, loop", Statements.SelectLoop);

statementType([
  "UPDATE ztab SET g = 1 WHERE f IN ( ! ).",
  "UPDATE ztab SET g = 1 WHERE EXISTS ( ! OFFSET @o ).",
].map(expand), "subquery with ORDER BY, UPDATE", Statements.UpdateDatabase);

statementType([
  "DELETE FROM ztab WHERE f IN ( ! ).",
  "DELETE FROM ztab WHERE f = ( ! ) ORDER BY f UP TO 1 ROWS.",
].map(expand), "subquery with ORDER BY, DELETE", Statements.DeleteDatabase);

statementType([
  "OPEN CURSOR @DATA(cursor) FOR # WHERE f IN ( ! ) ORDER BY f.",
].map(expand), "subquery with ORDER BY, OPEN CURSOR", Statements.OpenCursor);

statementType([
  "WITH +c AS ( # WHERE f IN ( ! ) ) SELECT f FROM +c WHERE f IN ( SELECT f FROM +c ORDER BY f ) INTO TABLE @DATA(tab).",
].map(expand), "subquery with ORDER BY, WITH", Statements.With);

statementExpectFail([
  "f IN ( # UP TO 1 ROWS )",
  "f IN ( # OFFSET 1 )",
  "f IN ( # ORDER BY )",
  "f IN ( # ORDER BY f OFFSET 1 )",
  "f IN ( # ORDER BY f OFFSET 1 UP TO 1 ROWS )",
  "f IN ( # UP TO 1 ROWS ORDER BY f )",
  "f IN ( # %_HINTS HDB 'X' ORDER BY f )",
  "f IN ( # ORDER BY f %_HINTS HDB 'X' UP TO 1 ROWS )",
  "f IN ( ! INTO TABLE @tab )",
  "f IN ( ! BYPASSING BUFFER )",
  "f IN ( ! PRIVILEGED ACCESS )",
  "f IN ( ( # ) ORDER BY f )",
  "f IN ( ( # ORDER BY f ) ORDER BY f )",
  "f IN ( ( # ORDER BY f ) UP TO 1 ROWS )",
  "f IN ( ( ! ) OFFSET 1 )",
  "f IN ( ( ! ) UNION # )",
  "f IN ( # UNION ( ! ) )",
  "f IN ( ! UNION # )",
  "EXISTS ( ( ! ) EXCEPT ( ! ) )",
].map(where), "subquery with ORDER BY");

describe("subquery with ORDER BY, tree", () => {

  function parseSelect(condition: string) {
    const statement = parse(where(condition), Config.getDefault(Version.v816)).getStatements()[0];
    expect(statement.get()).to.be.instanceof(Statements.Select);
    return statement;
  }

  it("the clauses belong to the subquery", () => {
    const select = parseSelect("f IN ( ( ! OFFSET 1 ) )").findDirectExpression(Expressions.Select)!;
    expect(select.findDirectExpression(Expressions.SQLOrderBy)).to.equal(undefined);
    const subquery = select.findFirstExpression(Expressions.SQLIn)!
      .findDirectExpression(Expressions.SQLOrderedSubquery)!
      .findDirectExpression(Expressions.SQLOrderedSubquery)!;
    expect(subquery.findDirectExpression(Expressions.SQLOrderBy)?.concatTokens()).to.equal("ORDER BY f");
    expect(subquery.findDirectExpression(Expressions.SQLUpTo)?.concatTokens()).to.equal("UP TO 1 ROWS");
    expect(subquery.findDirectExpression(Expressions.SQLOffset)?.concatTokens()).to.equal("OFFSET 1");
  });

  it("without ORDER BY the tree has no node for it", () => {
    const sqlIn = parseSelect("f IN ( ( # ) )").findFirstExpression(Expressions.SQLIn)!;
    expect(sqlIn.findDirectExpression(Expressions.SQLSetOpGroup)).to.not.equal(undefined);
    expect(sqlIn.findFirstExpression(Expressions.SQLOrderedSubquery)).to.equal(undefined);
  });

  it("many levels are parsed fast", () => {
    parseSelect("f IN " + "( ".repeat(12) + "!" + " )".repeat(12));
    parseSelect("f IN ( # WHERE ".repeat(4) + "f = 'X'" + " ORDER BY f )".repeat(4));
  }).timeout(1000);

});
