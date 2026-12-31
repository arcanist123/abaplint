import {expect} from "chai";
import {getStatements, statementExpectFail, statementType, statementVersion, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {LanguageVersion, Release} from "../../../src/version";

const start = "SELECT SINGLE f FROM ztab WHERE f = 'A'";

statementType([
  // the additions of SINGLE at the end of the statement
  `${start} INTO @f FOR UPDATE NOWAIT.`,
  `${start} INTO @f FOR UPDATE.`,
  // targets
  `${start} INTO @DATA(g) FOR UPDATE NOWAIT.`,
  `${start} INTO @FINAL(g) FOR UPDATE NOWAIT.`,
  `${start} INTO NEW @DATA(g) FOR UPDATE NOWAIT.`,
  `${start} INTO (@f) FOR UPDATE NOWAIT.`,
  `${start} INTO ( @f ) FOR UPDATE NOWAIT.`,
  `${start} INTO @row-f FOR UPDATE NOWAIT.`,
  `${start} INTO CORRESPONDING FIELDS OF @row FOR UPDATE NOWAIT.`,
  `${start} INTO @for FOR UPDATE NOWAIT.`,
  `${start} INTO @update FOR UPDATE.`,
  `SELECT SINGLE f, g FROM ztab WHERE f = 'A' INTO (@f, @DATA(g)) FOR UPDATE NOWAIT.`,
  `SELECT SINGLE * FROM ztab WHERE f = 'A' INTO @DATA(row) FOR UPDATE NOWAIT.`,
  `SELECT SINGLE f AS for FROM ztab WHERE f = 'A' INTO @f FOR UPDATE NOWAIT.`,
  // sources, conditions
  `SELECT SINGLE FROM ztab FIELDS f, g WHERE f = 'A' INTO @DATA(row) FOR UPDATE NOWAIT.`,
  `SELECT SINGLE f FROM ztab USING CLIENT '000' WHERE f = 'A' INTO @f FOR UPDATE NOWAIT.`,
  `SELECT SINGLE a~f FROM ztab AS a INNER JOIN ztab2 AS b ON a~f = b~f WHERE a~f = 'A' INTO @f FOR UPDATE NOWAIT.`,
  `SELECT SINGLE f FROM (tab) WHERE f = 'A' INTO @f FOR UPDATE NOWAIT.`,
  `SELECT SINGLE (list) FROM ztab WHERE (cond) INTO @f FOR UPDATE NOWAIT.`,
  // between INTO and FOR UPDATE, only OPTIONS goes behind it
  `${start} INTO @f BYPASSING BUFFER FOR UPDATE NOWAIT.`,
  `${start} INTO @f CONNECTION (con) FOR UPDATE NOWAIT.`,
  `${start} INTO @f BYPASSING BUFFER CONNECTION (con) FOR UPDATE NOWAIT.`,
  `${start} INTO @f CONNECTION (con) BYPASSING BUFFER FOR UPDATE NOWAIT.`,
  `${start} INTO @f PRIVILEGED ACCESS CONNECTION (con) FOR UPDATE NOWAIT.`,
  `${start} INTO @f PRIVILEGED ACCESS BYPASSING BUFFER FOR UPDATE NOWAIT.`,
  `${start} INTO @f EXTENDED RESULT @res FOR UPDATE NOWAIT.`,
  `${start} INTO @DATA(g) CREATING LOCATOR FOR ALL COLUMNS FOR UPDATE NOWAIT.`,
  `${start} %_HINTS HDB 'x' INTO @f FOR UPDATE NOWAIT.`,
  `${start} INTO @f FOR UPDATE NOWAIT OPTIONS USING CLIENT '000'.`,
  `${start} INTO @f FOR UPDATE NOWAIT OPTIONS BYPASSING BUFFER.`,
  `${start} INTO @f FOR UPDATE OPTIONS PRIVILEGED ACCESS.`,
  // directly behind SINGLE
  `SELECT SINGLE FOR UPDATE f FROM ztab WHERE f = 'A' INTO @f.`,
  `SELECT SINGLE FOR UPDATE f FROM ztab INTO @f.`,
  `SELECT SINGLE FOR UPDATE f FROM ztab INTO f WHERE f = 'A'.`,
], "SELECT SINGLE, FOR UPDATE", Statements.Select);

statementExpectFail([
  // not at the end
  `SELECT SINGLE FOR UPDATE NOWAIT f, g FROM ztab WHERE f = 'A' INTO @f.`,
  `SELECT SINGLE f FROM ztab FOR UPDATE NOWAIT WHERE f = 'A' INTO @f.`,
  `${start} FOR UPDATE NOWAIT INTO @f.`,
  `${start} INTO @f FOR UPDATE NOWAIT BYPASSING BUFFER.`,
  `${start} INTO @f FOR UPDATE NOWAIT CONNECTION (con).`,
  `${start} INTO @f OPTIONS USING CLIENT '000' FOR UPDATE NOWAIT.`,
  // INTO in front of WHERE or FROM, or no INTO
  `SELECT SINGLE f FROM ztab INTO @f WHERE f = 'A' FOR UPDATE NOWAIT.`,
  `SELECT SINGLE f FROM ztab INTO f FOR UPDATE NOWAIT WHERE f = 'A'.`,
  `SELECT SINGLE f INTO f FROM ztab WHERE f = 'A' FOR UPDATE NOWAIT.`,
  `${start} FOR UPDATE NOWAIT.`,
  // twice, or incomplete
  `SELECT SINGLE FOR UPDATE f FROM ztab WHERE f = 'A' INTO @f FOR UPDATE NOWAIT.`,
  `SELECT SINGLE FOR UPDATE f FROM ztab WHERE f = 'A' INTO @f FOR UPDATE.`,
  `${start} INTO @f NOWAIT.`,
  // without WHERE, or with a clause that excludes it
  `SELECT SINGLE f FROM ztab INTO @f FOR UPDATE NOWAIT.`,
  `${start} GROUP BY f INTO @f FOR UPDATE NOWAIT.`,
  `${start} HAVING COUNT( * ) > 1 INTO @f FOR UPDATE.`,
  `${start} INTO TABLE @tab FOR UPDATE NOWAIT.`,
  `${start} INTO @f UP TO 1 ROWS FOR UPDATE NOWAIT.`,
  // without SINGLE, in a union and in a subquery
  `SELECT f FROM ztab WHERE f = 'A' INTO @f FOR UPDATE NOWAIT.`,
  `SELECT f FROM ztab WHERE f = 'A' INTO TABLE @tab FOR UPDATE NOWAIT.`,
  `SELECT f FROM ztab UNION SELECT f FROM ztab2 WHERE f = 'A' INTO TABLE @tab FOR UPDATE NOWAIT.`,
  `SELECT f FROM ztab WHERE f IN ( SELECT f FROM ztab2 WHERE f = 'A' FOR UPDATE NOWAIT ) INTO TABLE @tab.`,
], "SELECT, wrong use of FOR UPDATE NOWAIT");

statementVersion([
  {abap: `${start} INTO @f FOR UPDATE NOWAIT.`, rel: Release.v757},
], "SELECT SINGLE, FOR UPDATE NOWAIT", Statements.Select);

statementVersionFail([
  {abap: `${start} INTO @f FOR UPDATE NOWAIT.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "SELECT SINGLE, FOR UPDATE NOWAIT for key users");

describe("SELECT SINGLE, the tree with FOR UPDATE NOWAIT", () => {
  it("the clauses are the same as without it", () => {
    const clauses = (abap: string) => getStatements(abap, Release.v816)[0].findFirstExpression(Expressions.Select)!
      .getChildren().filter(c => c.get() instanceof Object && "getRunnable" in c.get()).map(c => c.concatTokens());
    const without = clauses(`SELECT SINGLE FROM ztab FIELDS f, g WHERE f = 'A' INTO (@f, @DATA(g)).`);
    expect(without.length).to.equal(4);
    expect(clauses(`SELECT SINGLE FROM ztab FIELDS f, g WHERE f = 'A' INTO (@f, @DATA(g)) FOR UPDATE NOWAIT.`)).to.deep.equal(without);
  });
});
