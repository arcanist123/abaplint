import {expect} from "chai";
import {getStatements, statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {LanguageVersion, Release} from "../../../src/version";

const one = "SELECT f FROM ztab";
const cte = "WITH +a AS ( SELECT f FROM ztab ) SELECT f FROM +a";
const operators = ["UNION", "UNION ALL", "UNION DISTINCT", "INTERSECT", "INTERSECT DISTINCT", "EXCEPT", "EXCEPT DISTINCT"];
const all = (behind: string[]) => operators.flatMap(o => behind.map(b => `${one} ${o} ${one} ${b}.`));

statementType([
  ...all([
    `INTO TABLE @t`,
    `INTO TABLE @t BYPASSING BUFFER`,
    `INTO TABLE @t CONNECTION (con)`,
    `INTO TABLE @t PRIVILEGED ACCESS`,
    `INTO TABLE @t CONNECTION (con) BYPASSING BUFFER`,
    `INTO TABLE @t PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con)`,
    `INTO TABLE @t OPTIONS USING CLIENT '000'`,
    `ORDER BY f INTO TABLE @t CONNECTION (con)`,
  ]),
  `${one} UNION ${one} INTO TABLE @t CONNECTION default.`,
  `${one} UNION ${one} INTO TABLE @t CONNECTION ('X').`,
  `${one} UNION ${one} INTO TABLE @t OPTIONS USING CLIENT @client PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con).`,
  // targets
  `${one} UNION ${one} APPENDING TABLE @t BYPASSING BUFFER.`,
  `${one} UNION ${one} INTO CORRESPONDING FIELDS OF TABLE @t CONNECTION (con).`,
  `${one} UNION ${one} APPENDING CORRESPONDING FIELDS OF TABLE @t OPTIONS USING CLIENT '000'.`,
  `${one} UNION ${one} INTO TABLE @DATA(d) BYPASSING BUFFER.`,
  `${one} UNION ${one} INTO TABLE NEW @DATA(d) CONNECTION (con).`,
  `${one} UNION ${one} INTO TABLE @package.`,
  `${one} UNION ${one} INTO TABLE @options OPTIONS USING CLIENT '000'.`,
  `${one} UNION ${one} INTO TABLE @t EXTENDED RESULT @res.`,
  `${one} UNION ${one} INTO TABLE @t EXTENDED RESULT @res PRIVILEGED ACCESS CONNECTION (con).`,
  // the queries
  `${one} UNION ( ${one} ) INTO TABLE @t CONNECTION (con).`,
  `${one} UNION ( ${one} EXCEPT ${one} ) ORDER BY f INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con).`,
  `${one} UNION ${one} EXCEPT ${one} INTERSECT ${one} INTO TABLE @t BYPASSING BUFFER.`,
  `${one} USING CLIENT '000' UNION ${one} INTO TABLE @t CONNECTION (con).`,
  `${one} AS bypassing UNION ${one} AS connection INTO TABLE @t CONNECTION (con).`,
  `${one} UNION ${one} %_HINTS HDB 'x' INTO TABLE @t CONNECTION (con).`,
  `${one} UNION ${one} GROUP BY f HAVING f = 'A' INTO TABLE @t CONNECTION (con).`,
  `SELECT DISTINCT f FROM ztab UNION SELECT FROM ztab FIELDS f WHERE f = 'A' INTO TABLE @t PRIVILEGED ACCESS BYPASSING BUFFER.`,
  `SELECT ('F') FROM ('ZTAB') UNION ${one} INTO TABLE @t CONNECTION (con).`,
  `SELECT COUNT( * ) FROM ztab UNION SELECT COUNT( * ) FROM ztab INTO TABLE @t CONNECTION (con).`,
], "SELECT, UNION, INTERSECT and EXCEPT with additions behind INTO", Statements.Select);

statementType([
  ...all([
    `INTO TABLE @t PACKAGE SIZE 5`,
    `INTO TABLE @t PACKAGE SIZE 5 BYPASSING BUFFER`,
    `INTO TABLE @t CONNECTION (con) PACKAGE SIZE @n BYPASSING BUFFER`,
    `INTO TABLE @t PRIVILEGED ACCESS PACKAGE SIZE 5 CONNECTION (con)`,
    `INTO TABLE @t PACKAGE SIZE 5 OPTIONS USING CLIENT '000'`,
    `ORDER BY f INTO TABLE @t PACKAGE SIZE 5 CONNECTION (con)`,
    `INTO @f`,
    `INTO @f CONNECTION (con) BYPASSING BUFFER`,
    `INTO @f PRIVILEGED ACCESS BYPASSING BUFFER`,
    `INTO @f OPTIONS USING CLIENT '000'`,
    `INTO (@f) CONNECTION (con)`,
  ]),
  `${one} UNION ${one} APPENDING TABLE @t PACKAGE SIZE @( n + 1 ) CONNECTION (con).`,
  `${one} UNION ${one} INTO CORRESPONDING FIELDS OF TABLE @t CONNECTION (con) PACKAGE SIZE 5.`,
  `${one} UNION ${one} INTO TABLE NEW @DATA(d) PACKAGE SIZE 5 CONNECTION (con).`,
  `${one} UNION ${one} INTO TABLE @t EXTENDED RESULT @res PRIVILEGED ACCESS PACKAGE SIZE 5 BYPASSING BUFFER.`,
  `${one} UNION ( ${one} UNION ${one} ) INTO TABLE @t PACKAGE SIZE 5 CONNECTION (con).`,
  `${one} UNION ${one} INTO @DATA(d) CONNECTION (con).`,
  `${one} UNION ${one} INTO NEW @DATA(d) CONNECTION (con).`,
  `${one} UNION ${one} INTO CORRESPONDING FIELDS OF @row CONNECTION (con).`,
  `${one} UNION ${one} INTO @f EXTENDED RESULT @res BYPASSING BUFFER.`,
  `SELECT f, g FROM ztab UNION SELECT f, g FROM ztab INTO (@f, @g) CONNECTION (con).`,
  // a loop, unlike a single query with only an aggregate
  `SELECT COUNT( * ) FROM ztab UNION SELECT COUNT( * ) FROM ztab INTO @n CONNECTION (con).`,
], "SELECT loop, UNION, INTERSECT and EXCEPT with additions behind INTO", Statements.SelectLoop);

statementType([
  `${cte} UNION ${one} INTO TABLE @t BYPASSING BUFFER.`,
  `${cte} UNION ${one} INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `${cte} EXCEPT ${one} ORDER BY f INTO TABLE @t CONNECTION (con).`,
  `${cte} INTERSECT ( ${one} ) INTO TABLE @t OPTIONS USING CLIENT '000'.`,
], "WITH, UNION, INTERSECT and EXCEPT with additions behind INTO", Statements.With);

statementType([
  `${cte} UNION ${one} INTO TABLE @t PACKAGE SIZE 5 CONNECTION (con).`,
  `${cte} EXCEPT ${one} INTO TABLE @t CONNECTION (con) PACKAGE SIZE 5.`,
  `${cte} UNION ${one} INTO TABLE @t PACKAGE SIZE 5 OPTIONS USING CLIENT '000'.`,
  `${cte} INTERSECT ${one} INTO @f CONNECTION (con).`,
  `${cte} UNION ${one} ORDER BY f INTO @f OPTIONS USING CLIENT '000'.`,
], "WITH loop, UNION, INTERSECT and EXCEPT with additions behind INTO", Statements.WithLoop);

statementExpectFail([
  ...["UNION", "INTERSECT", "EXCEPT"].flatMap(o => [
    // not possible with a set operator
    `INTO TABLE @t UP TO 5 ROWS`,
    `INTO TABLE @t BYPASSING BUFFER UP TO 5 ROWS`,
    `ORDER BY f INTO TABLE @t OFFSET 5`,
    `INTO @f UP TO 5 ROWS`,
    `INTO TABLE @DATA(d) CREATING LOCATOR FOR ALL COLUMNS`,
    // the order
    `INTO TABLE @t BYPASSING BUFFER PRIVILEGED ACCESS`,
    `INTO TABLE @t PACKAGE SIZE 5 PRIVILEGED ACCESS`,
    `INTO TABLE @t OPTIONS USING CLIENT '000' PACKAGE SIZE 5`,
    `INTO TABLE @t CONNECTION (con) OPTIONS USING CLIENT '000'`,
    `INTO TABLE @t PACKAGE SIZE 5 BYPASSING BUFFER OPTIONS USING CLIENT '000'`,
    `INTO TABLE @t CONNECTION (con) EXTENDED RESULT @res`,
    `INTO TABLE @t CONNECTION (con) ORDER BY f`,
    `INTO TABLE @t CONNECTION (con) %_HINTS HDB 'x'`,
    // twice
    `INTO TABLE @t BYPASSING BUFFER CONNECTION (con) BYPASSING BUFFER`,
    `INTO TABLE @t PACKAGE SIZE 5 PACKAGE SIZE 5`,
    // PACKAGE SIZE needs a table
    `INTO @f PACKAGE SIZE 5`,
    `INTO (@f) CONNECTION (con) PACKAGE SIZE 5`,
  ].map(b => `${one} ${o} ${one} ${b}.`)),
  `${one} INTO TABLE @t CONNECTION (con) UNION ${one}.`,
], "SELECT, UNION, INTERSECT and EXCEPT with wrong additions behind INTO");

statementVersionFail([
  {abap: `${one} UNION ${one} INTO TABLE @t CONNECTION (con).`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "SELECT, UNION with CONNECTION behind INTO for key users");

describe("SELECT, the tree of UNION with additions behind INTO", () => {
  const children = (abap: string) => getStatements(abap, Release.v816)[0].findFirstExpression(Expressions.Select)!
    .getChildren().map(c => c.get().constructor.name);

  it("each addition is a clause of the select", () => {
    const without = children(`${one} UNION ${one} INTO TABLE @t.`);
    expect(without.slice(-2)).to.deep.equal(["SQLSetOp", "SQLIntoTable"]);
    const additions = "EXTENDED RESULT @r PRIVILEGED ACCESS CONNECTION (con) PACKAGE SIZE 5 BYPASSING BUFFER";
    expect(children(`${one} UNION ${one} INTO TABLE @t ${additions}.`))
      .to.deep.equal([...without,
        "SQLExtendedResult", "SQLPrivilegedAccess", "DatabaseConnection", "SQLPackageSize", "SQLBypassingBuffer"]);
    expect(children(`${one} UNION ${one} INTO TABLE @t PACKAGE SIZE 5 OPTIONS USING CLIENT '000'.`))
      .to.deep.equal([...without, "SQLPackageSize", "SQLOptions"]);
  });
});
