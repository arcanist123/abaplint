import {expect} from "chai";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import * as Statements from "../../../src/abap/2_statements/statements";
import {parse, statementExpectFail, statementType} from "../_utils";

// "#" is a select, "!" one with ORDER BY and UP TO
const expand = (code: string) => code.replace(/!/g, "# ORDER BY f UP TO 1 ROWS").replace(/#/g, "SELECT f, g FROM zother");

// the forms that the statement SELECT has too
const plain = [
  "( # )",
  "( # ORDER BY f )",
  "( # UNION # )",
  "( # UNION ( # ) )",
  "( # UNION ALL # EXCEPT ( # UNION # ) )",
  "( # USING CLIENT @client )",
  "( # USING CLIENT @client UNION # USING CLIENT @client )",
  "( # OPTIONS USING CLIENT @client PRIVILEGED ACCESS )",
  "( # PRIVILEGED ACCESS )",
  "( # UNION # OPTIONS PRIVILEGED ACCESS )",
  "( # %_HINTS HDB 'X' PRIVILEGED ACCESS )",
  "( SELECT FROM zother FIELDS DISTINCT f, g WHERE f = @f GROUP BY f, g )",
  "( SELECT * FROM zother )",
];

const extended = [
  "( ( # ) )",
  "( ( ( # ) ) )",
  "( ( # ) UNION ( # ) )",
  "( ( # ) UNION # )",
  "( ( # ) INTERSECT DISTINCT # )",
  "( ( # UNION # ) EXCEPT # )",
  "( ( # UNION # ) EXCEPT ( # UNION # ) )",
  "( ( ( # UNION ALL # ) EXCEPT # ) INTERSECT # )",
  "( ! )",
  "( ! OFFSET 1 )",
  "( # ORDER BY f, g DESCENDING UP TO @n ROWS OFFSET @( n + 1 ) )",
  "( # ORDER BY PRIMARY KEY UP TO 1 ROWS )",
  "( ( # ORDER BY f ) )",
  "( ( ! ) )",
  "( ( ( ! OFFSET @n ) ) )",
  "( SELECT * FROM zother ORDER BY f UP TO 1 ROWS )",
  "( SELECT FROM zother FIELDS f, g WHERE f = @f ORDER BY f UP TO 1 ROWS )",
  "( SELECT f, COUNT( * ) AS c FROM zother GROUP BY f HAVING COUNT( * ) > 1 ORDER BY c UP TO 1 ROWS )",
  "( ( SELECT FROM zother FIELDS f, g WHERE f = @f ) )",
  "( ( SELECT DISTINCT f FROM zother GROUP BY f HAVING f = 'A' ) )",
  "( ( SELECT a~f, b~g FROM zother AS a INNER JOIN zmore AS b ON a~f = b~f ) )",
  "( ( SELECT f FROM (name) WHERE (name) ORDER BY (name) ) )",
  "( ( SELECT f FROM @itab AS i ) )",
  "( ( # WHERE f IN ( ( ! ) ) ) )",
  "( # USING CLIENT @client ORDER BY f UP TO 1 ROWS )",
  "( ( # USING CLIENT @client ) )",
  "( ! %_HINTS HDB 'X' )",
  "( ( ! %_HINTS HDB 'X' ) )",
  "( ( # %_HINTS HDB 'X' ) UNION # )",
  "( ! OPTIONS USING CLIENT @client )",
  "( ! PRIVILEGED ACCESS )",
  "( ! %_HINTS HDB 'X' OPTIONS PRIVILEGED ACCESS )",
  "( ( # ) OPTIONS PRIVILEGED ACCESS )",
  "( ( # ) PRIVILEGED ACCESS )",
  "( ( ! ) OPTIONS USING CLIENT @client PRIVILEGED ACCESS )",
  "( # UNION ( # ) OPTIONS PRIVILEGED ACCESS )",
  "( ( # ) UNION ( # ) OPTIONS PRIVILEGED ACCESS )",
  "( ( # UNION # ) EXCEPT # OPTIONS USING CLIENT @client )",
];

const invalid = [
  "( )",
  "( ( ) )",
  "( ( # ) # )",
  "( ( # ) ORDER BY f )",
  "( ( # ) ! )",
  "( ( # ) UP TO 1 ROWS )",
  "( ( # ) WHERE f = 'A' )",
  "( ( # ) %_HINTS HDB 'X' )",
  "( ( ! ) UNION # )",
  "( # UNION ( ! ) )",
  "( ( # UNION # ) ORDER BY f UP TO 1 ROWS )",
  "( # UNION ! )",
  "( # ORDER BY f OFFSET 1 )",
  "( # OPTIONS PRIVILEGED ACCESS ORDER BY f UP TO 1 ROWS )",
  "( ( ! OPTIONS PRIVILEGED ACCESS ) )",
  "( ! INTO @wa )",
  "( ( # INTO @wa ) )",
  "( ( # INTO TABLE @itab ) )",
  "( ( # ) INTO TABLE @itab )",
  "( ( # ) OPTIONS )",
  "( ( # ) ) UNION #",
  "( ( # ) ) ORDER BY f",
  "(( # ) )",
  "( ( # ))",
];

const inserts = (subqueries: string[], target = "ztab") => subqueries.map(s => expand(`INSERT ${target} FROM ${s}.`));
const modifies = (subqueries: string[], target = "ztab") => subqueries.map(s => expand(`MODIFY ${target} FROM ${s}.`));

statementType(inserts([...plain, ...extended]), "INSERT FROM subquery", Statements.InsertDatabase);
statementType(modifies([...plain, ...extended]), "MODIFY FROM subquery", Statements.ModifyDatabase);

const some = ["( ( # ) )", "( ( # ) UNION # )", "( ! )"];
const targets = ["(name)", "('ZTAB')", "ztab USING CLIENT @client", "ztab CONNECTION con", "ztab USING CLIENT @client CONNECTION con"];
statementType(targets.flatMap(t => inserts(some, t)), "INSERT FROM subquery, target", Statements.InsertDatabase);
statementType(targets.flatMap(t => modifies(some, t)), "MODIFY FROM subquery, target", Statements.ModifyDatabase);

const options = some.map(s => s + " OPTIONS USING CLIENT @client");
statementType(inserts(options), "INSERT FROM subquery, OPTIONS", Statements.InsertDatabase);
statementType(modifies(options), "MODIFY FROM subquery, OPTIONS", Statements.ModifyDatabase);

statementExpectFail(inserts(invalid), "INSERT FROM subquery");
statementExpectFail(modifies(invalid), "MODIFY FROM subquery");
statementExpectFail([
  "INSERT INTO ztab FROM ( ( # ) ).",
  "INSERT INTO ztab VALUES ( ( # ) ).",
  "INSERT ztab FROM TABLE ( ( # ) ).",
  "MODIFY ztab FROM TABLE ( ( # ) ).",
  "UPDATE ztab FROM ( # ).",
  "UPDATE ztab FROM ( ( # ) ).",
].map(expand), "subquery in other places");

describe("INSERT and MODIFY FROM subquery, tree", () => {
  const statement = (code: string) => parse(expand(code)).getStatements()[0];

  for (const keyword of ["INSERT", "MODIFY"]) {
    it(`${keyword}, the forms of the statement SELECT keep its expression`, () => {
      for (const subquery of plain) {
        const node = statement(`${keyword} ztab FROM ${subquery}.`);
        expect(node.findDirectExpression(Expressions.Select), subquery).to.not.equal(undefined);
        expect(node.findDirectExpression(Expressions.SQLDmlSubquery), subquery).to.equal(undefined);
      }
    });

    it(`${keyword}, the other forms`, () => {
      for (const subquery of extended) {
        const node = statement(`${keyword} ztab FROM ${subquery}.`);
        expect(node.findDirectExpression(Expressions.Select), subquery).to.equal(undefined);
        expect(node.findDirectExpression(Expressions.SQLDmlSubquery), subquery).to.not.equal(undefined);
        expect(node.getChildren().length, subquery).to.equal(7);
      }
    });
  }
});
