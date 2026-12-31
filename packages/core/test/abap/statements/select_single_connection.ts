import {expect} from "chai";
import {getStatements, statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {LanguageVersion, Release} from "../../../src/version";

const where = "WHERE f = 'A'";

const statements: string[] = [];
for (const both of ["CONNECTION (con) BYPASSING BUFFER", "BYPASSING BUFFER CONNECTION (con)"]) {
  statements.push(
    // INTO behind FROM
    `SELECT SINGLE f FROM ztab ${both} INTO @f ${where}.`,
    `SELECT SINGLE f FROM ztab ${both} INTO f ${where} GROUP BY f HAVING f = 'A'.`,
    `SELECT SINGLE f FROM ztab ${both} INTO (f) ${where}.`,
    `SELECT SINGLE f FROM ztab ${both} INTO @f.`,
    `SELECT SINGLE f FROM ztab USING CLIENT '000' ${both} INTO @f ${where}.`,
    // INTO in front of FROM
    `SELECT SINGLE f INTO f FROM ztab ${both} ${where}.`,
    `SELECT SINGLE f INTO (f) FROM ztab ${both} ${where}.`,
    `SELECT SINGLE * INTO @DATA(g) FROM ztab ${both} ${where}.`,
    `SELECT SINGLE * INTO w FROM ztab CLIENT SPECIFIED ${both} ${where}.`,
    `SELECT SINGLE * INTO @w FROM ztab USING CLIENT '000' ${both} ${where}.`,
    `SELECT SINGLE a~f INTO f FROM ztab AS a INNER JOIN ztab2 AS b ON a~f = b~f ${both} WHERE a~f = 'A'.`,
    `SELECT SINGLE * INTO w FROM (tab) ${both} WHERE (cond).`,
    // without INTO
    `SELECT SINGLE * FROM ztab ${both} ${where}.`,
    `SELECT SINGLE * FROM ztab ${both}.`,
    `SELECT SINGLE * FROM ztab CLIENT SPECIFIED ${both} ${where}.`,
    `SELECT SINGLE * FROM ztab ${both} ${where} %_HINTS HDB 'x'.`,
    `SELECT SINGLE FOR UPDATE * FROM ztab ${both} ${where}.`,
    `SELECT SINGLE COUNT( * ) FROM ztab ${both} ${where}.`,
  );
}

statementType([
  ...statements,
  `SELECT SINGLE * FROM ztab CONNECTION default BYPASSING BUFFER INTO w ${where}.`,
  `SELECT SINGLE * FROM ztab CONNECTION ('X') BYPASSING BUFFER INTO w ${where}.`,
  `SELECT SINGLE f FROM ztab CONNECTION (con) INTO @f BYPASSING BUFFER ${where}.`,
], "SELECT SINGLE, CONNECTION and BYPASSING BUFFER behind FROM", Statements.Select);

statementExpectFail([
  `SELECT SINGLE f FROM ztab CONNECTION (con) CONNECTION (con) INTO @f ${where}.`,
  `SELECT SINGLE f FROM ztab CONNECTION (con) BYPASSING BUFFER CONNECTION (con) INTO @f ${where}.`,
  `SELECT SINGLE f FROM ztab BYPASSING BUFFER CONNECTION (con) BYPASSING BUFFER INTO @f ${where}.`,
  `SELECT SINGLE f INTO f FROM ztab CONNECTION (con) BYPASSING BUFFER CONNECTION (con) ${where}.`,
  `SELECT SINGLE * FROM ztab BYPASSING BUFFER BYPASSING BUFFER ${where}.`,
  `SELECT SINGLE * FROM ztab CONNECTION (con) CLIENT SPECIFIED BYPASSING BUFFER ${where}.`,
  `SELECT SINGLE * FROM ztab CONNECTION (con) ${where} BYPASSING BUFFER.`,
], "SELECT SINGLE, wrong additions behind FROM");

statementVersionFail([
  {abap: `SELECT SINGLE f FROM ztab CONNECTION (con) BYPASSING BUFFER INTO @f.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "SELECT SINGLE, CONNECTION in front of BYPASSING BUFFER for key users");

describe("SELECT SINGLE, the tree with CONNECTION and BYPASSING BUFFER behind FROM", () => {
  const children = (abap: string) => getStatements(abap, Release.v816)[0].findFirstExpression(Expressions.Select)!
    .getChildren().map(c => c.get().constructor.name);

  for (const [before, after] of [["", "INTO @f"], ["INTO @f", ""], ["", ""]]) {
    it(`both orders have the same clauses, '${before}' '${after}'`, () => {
      const first = children(`SELECT SINGLE f ${before} FROM ztab BYPASSING BUFFER CONNECTION (con) ${after} ${where}.`);
      const second = children(`SELECT SINGLE f ${before} FROM ztab CONNECTION (con) BYPASSING BUFFER ${after} ${where}.`);
      const index = first.indexOf("SQLBypassingBuffer");
      expect(first.slice(index, index + 2)).to.deep.equal(["SQLBypassingBuffer", "DatabaseConnection"]);
      expect(second.slice(index, index + 2)).to.deep.equal(["DatabaseConnection", "SQLBypassingBuffer"]);
      expect([...second].sort()).to.deep.equal([...first].sort());
    });
  }
});
