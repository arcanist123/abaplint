import {expect} from "chai";
import {getStatements, statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {Release} from "../../../src/version";

const query = "SELECT f FROM ztab";
const start = `OPEN CURSOR @cu FOR ${query} WHERE f = 'A'`;

const tests = [
  // the obsolete additions, PRIVILEGED ACCESS is the first one
  `${start} BYPASSING BUFFER.`,
  `${start} CONNECTION (con).`,
  `${start} PRIVILEGED ACCESS.`,
  `${start} CONNECTION (con) BYPASSING BUFFER.`,
  `${start} BYPASSING BUFFER CONNECTION (con).`,
  `${start} PRIVILEGED ACCESS BYPASSING BUFFER.`,
  `${start} PRIVILEGED ACCESS CONNECTION (con).`,
  `${start} PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con).`,
  `${start} PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  // UP TO and OFFSET at any position behind PRIVILEGED ACCESS
  `${start} UP TO 5 ROWS.`,
  `${start} ORDER BY f UP TO 5 ROWS.`,
  `${start} ORDER BY f UP TO @( n + 1 ) ROWS OFFSET @n.`,
  `${start} ORDER BY f OFFSET 5.`,
  `${start} ORDER BY f OFFSET 5 UP TO 5 ROWS.`,
  `${start} ORDER BY f BYPASSING BUFFER UP TO 5 ROWS.`,
  `${start} ORDER BY f UP TO 5 ROWS BYPASSING BUFFER.`,
  `${start} ORDER BY f CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER.`,
  `${start} ORDER BY f PRIVILEGED ACCESS UP TO 5 ROWS BYPASSING BUFFER.`,
  // OPTIONS
  `${start} OPTIONS BYPASSING BUFFER.`,
  `${start} OPTIONS PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con).`,
  `${start} ORDER BY f UP TO 5 ROWS OPTIONS BYPASSING BUFFER.`,
  `${start} ORDER BY f UP TO 5 ROWS OFFSET 5 OPTIONS USING CLIENT @client.`,
  // clauses in front of them
  `${start} GROUP BY f BYPASSING BUFFER.`,
  `${start} GROUP BY f HAVING f > 'A' ORDER BY f PRIVILEGED ACCESS BYPASSING BUFFER UP TO 5 ROWS.`,
  `${start} %_HINTS HDB 'X' BYPASSING BUFFER.`,
  `${start} %_HINTS HDB 'X' PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con).`,
  `${start} %_HINTS HDB 'X' UP TO 5 ROWS.`,
  `OPEN CURSOR @cu FOR ${query} FOR ALL ENTRIES IN @t WHERE f = @t-f PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `OPEN CURSOR @cu FOR ${query} FOR ALL ENTRIES IN @t WHERE f = @t-f UP TO 5 ROWS BYPASSING BUFFER.`,
  `OPEN CURSOR @cu FOR ${query} PRIVILEGED ACCESS BYPASSING BUFFER.`,
  `OPEN CURSOR @cu FOR ${query} CONNECTION (con) BYPASSING BUFFER.`,
  // set operators
  `${start} UNION ${query} BYPASSING BUFFER.`,
  `${start} UNION ${query} WHERE f = 'B' PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con).`,
  `${start} UNION ALL ${query} ORDER BY f CONNECTION (con) BYPASSING BUFFER.`,
  `${start} UNION ${query} ORDER BY f OPTIONS BYPASSING BUFFER.`,
  `${start} UNION ( ${query} ) CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTERSECT ${query} WHERE f = 'B' BYPASSING BUFFER.`,
  `${start} EXCEPT ${query} WHERE f = 'B' ORDER BY f PRIVILEGED ACCESS BYPASSING BUFFER.`,
];

statementType(tests, "OPEN CURSOR with additions at the end", Statements.OpenCursor);

statementExpectFail([
  `${start} BYPASSING BUFFER PRIVILEGED ACCESS.`,
  `${start} BYPASSING BUFFER CONNECTION (con) PRIVILEGED ACCESS.`,
  `${start} BYPASSING BUFFER BYPASSING BUFFER.`,
  `${start} BYPASSING BUFFER OPTIONS BYPASSING BUFFER.`,
  `${start} BYPASSING BUFFER %_HINTS HDB 'X'.`,
  `${start} ORDER BY f UP TO 5 ROWS PRIVILEGED ACCESS.`,
  `${start} ORDER BY f UP TO 5 ROWS %_HINTS HDB 'X'.`,
  `${start} PACKAGE SIZE 5.`,
  `${start} BYPASSING BUFFER PACKAGE SIZE 5.`,
  `${start} BYPASSING BUFFER UNION ${query}.`,
  `${start} UNION ( ${query} WHERE f = 'B' BYPASSING BUFFER ).`,
], "OPEN CURSOR with additions, wrong order");

statementVersionFail([
  {abap: `${start} ORDER BY f OFFSET 5.`, rel: Release.v750},
], "OPEN CURSOR with additions, version");

describe("OPEN CURSOR with additions, nodes", () => {

  // the additions are no columns of a list without commas
  for (const clause of ["ORDER BY f", "GROUP BY f", "ORDER BY f DESCENDING g"]) {
    it("BYPASSING BUFFER behind " + clause, () => {
      const statement = getStatements(`${start} ${clause} BYPASSING BUFFER UP TO 5 ROWS.`)[0];
      const found = statement.findFirstExpression(Expressions.SQLOrderBy) ?? statement.findFirstExpression(Expressions.SQLGroupBy);
      expect(found?.concatTokens()).to.equal(clause);
      expect(statement.findDirectExpressions(Expressions.SQLBypassingBuffer).length).to.equal(1);
      expect(statement.findDirectExpressions(Expressions.SQLUpTo).length).to.equal(1);
    });
  }

});
