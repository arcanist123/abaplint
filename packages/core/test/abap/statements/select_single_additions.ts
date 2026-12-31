import {expect} from "chai";
import {getStatements, statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {LanguageVersion, Release} from "../../../src/version";

const start = "SELECT SINGLE f FROM ztab WHERE f = 'A'";

statementType([
  // the obsolete additions behind a trailing INTO
  `${start} INTO @f BYPASSING BUFFER.`,
  `${start} INTO @f CONNECTION (con).`,
  `${start} INTO @f PRIVILEGED ACCESS.`,
  `${start} INTO @f CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO @f BYPASSING BUFFER CONNECTION (con).`,
  `${start} INTO @f PRIVILEGED ACCESS CONNECTION (con).`,
  `${start} INTO @f PRIVILEGED ACCESS BYPASSING BUFFER.`,
  `${start} INTO @f PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con).`,
  `${start} INTO @f PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO @f CONNECTION default BYPASSING BUFFER.`,
  `${start} INTO @f CONNECTION ('X') BYPASSING BUFFER.`,
  // or OPTIONS
  `${start} INTO @f OPTIONS USING CLIENT '000'.`,
  `${start} INTO @f OPTIONS USING CLIENT @client PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con).`,
  `${start} INTO @f OPTIONS USING ALL CLIENTS.`,
  `${start} INTO @f OPTIONS USING CLIENTS IN @range.`,
  `${start} INTO @f OPTIONS PRIVILEGED ACCESS.`,
  `${start} INTO @f OPTIONS BYPASSING BUFFER.`,
  `${start} INTO @f OPTIONS CONNECTION (con).`,
  // targets
  `${start} INTO CORRESPONDING FIELDS OF @row PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO CORRESPONDING FIELDS OF @row OPTIONS USING CLIENT '000'.`,
  `${start} INTO (@f) PRIVILEGED ACCESS BYPASSING BUFFER.`,
  `${start} INTO (@f, @DATA(g)) OPTIONS USING CLIENT '000'.`,
  `${start} INTO @DATA(g) CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO @DATA(g) OPTIONS USING CLIENT '000'.`,
  `${start} INTO NEW @DATA(g) BYPASSING BUFFER.`,
  `${start} INTO @row-f BYPASSING BUFFER.`,
  `${start} INTO @f EXTENDED RESULT @res PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO @f EXTENDED RESULT @res OPTIONS USING CLIENT '000'.`,
  `${start} INTO @DATA(g) CREATING LOCATOR FOR ALL COLUMNS BYPASSING BUFFER.`,
  // targets with the name of an addition
  `${start} INTO @bypassing BYPASSING BUFFER.`,
  `${start} INTO @connection CONNECTION (con).`,
  `${start} INTO @options OPTIONS PRIVILEGED ACCESS.`,
  `${start} INTO @privileged PRIVILEGED ACCESS BYPASSING BUFFER.`,
  `${start} INTO @options.`,
  `SELECT SINGLE options FROM ztab WHERE connection = @bypassing INTO @privileged BYPASSING BUFFER.`,
  // clauses in front of INTO
  `SELECT SINGLE FROM ztab FIELDS f WHERE f = 'A' INTO @f BYPASSING BUFFER CONNECTION (con).`,
  `SELECT SINGLE FROM ztab FIELDS f WHERE f = 'A' INTO @f OPTIONS USING CLIENT '000'.`,
  `SELECT SINGLE FROM ztab FIELDS f INTO @f PRIVILEGED ACCESS CONNECTION (con).`,
  `SELECT SINGLE f FROM ztab USING CLIENT '000' WHERE f = 'A' INTO @f BYPASSING BUFFER.`,
  `${start} GROUP BY f INTO @f BYPASSING BUFFER.`,
  `${start} GROUP BY f HAVING f = 'A' INTO @f OPTIONS USING CLIENT '000'.`,
  `${start} %_HINTS HDB 'x' INTO @f BYPASSING BUFFER.`,
  `SELECT SINGLE COUNT( * ) FROM ztab WHERE f = 'A' INTO @i BYPASSING BUFFER.`,
  // with FOR UPDATE
  `SELECT SINGLE FOR UPDATE f FROM ztab WHERE f = 'A' INTO @f PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `SELECT SINGLE FOR UPDATE f FROM ztab WHERE f = 'A' INTO @f OPTIONS USING CLIENT '000'.`,
  `${start} INTO @f BYPASSING BUFFER FOR UPDATE.`,
  // without WHERE
  `SELECT SINGLE f FROM ztab INTO @f CONNECTION (con) BYPASSING BUFFER.`,
  `SELECT SINGLE f FROM ztab INTO @f BYPASSING BUFFER CONNECTION (con).`,
  `SELECT SINGLE f FROM ztab INTO @f PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `SELECT SINGLE f FROM ztab INTO @f OPTIONS USING CLIENT '000'.`,
  `SELECT SINGLE f FROM ztab BYPASSING BUFFER INTO @f CONNECTION (con).`,
  `SELECT SINGLE f FROM ztab CONNECTION (con) INTO @f BYPASSING BUFFER.`,
  // INTO in front of WHERE
  `SELECT SINGLE f FROM ztab INTO f BYPASSING BUFFER WHERE f = 'A'.`,
  `SELECT SINGLE f FROM ztab INTO f CONNECTION (con) WHERE f = 'A'.`,
  `SELECT SINGLE f FROM ztab INTO f CONNECTION (con) BYPASSING BUFFER WHERE f = 'A'.`,
  `SELECT SINGLE f FROM ztab INTO f BYPASSING BUFFER CONNECTION (con) WHERE f = 'A' GROUP BY f.`,
  `SELECT SINGLE f FROM ztab INTO (f) CONNECTION (con) BYPASSING BUFFER WHERE f = 'A' %_HINTS HDB 'x'.`,
], "SELECT SINGLE, additions behind INTO", Statements.Select);

statementExpectFail([
  // PRIVILEGED ACCESS is the first one
  `${start} INTO @f CONNECTION (con) PRIVILEGED ACCESS.`,
  `${start} INTO @f BYPASSING BUFFER PRIVILEGED ACCESS.`,
  `SELECT SINGLE f FROM ztab INTO @f BYPASSING BUFFER PRIVILEGED ACCESS.`,
  // twice
  `${start} INTO @f BYPASSING BUFFER BYPASSING BUFFER.`,
  `${start} INTO @f CONNECTION (con) CONNECTION (con).`,
  `${start} INTO @f PRIVILEGED ACCESS PRIVILEGED ACCESS.`,
  `SELECT SINGLE f FROM ztab INTO @f CONNECTION (con) CONNECTION (con).`,
  `SELECT SINGLE f FROM ztab INTO f BYPASSING BUFFER WHERE f = 'A' BYPASSING BUFFER.`,
  // OPTIONS excludes the obsolete additions, and is there once
  `${start} INTO @f BYPASSING BUFFER OPTIONS USING CLIENT '000'.`,
  `${start} INTO @f CONNECTION (con) OPTIONS USING CLIENT '000'.`,
  `${start} INTO @f PRIVILEGED ACCESS OPTIONS USING CLIENT '000'.`,
  `${start} INTO @f OPTIONS USING CLIENT '000' OPTIONS USING CLIENT '000'.`,
  `${start} INTO @f OPTIONS.`,
  // in front of WHERE
  `SELECT SINGLE f FROM ztab INTO @f PRIVILEGED ACCESS WHERE f = 'A'.`,
  `SELECT SINGLE f FROM ztab INTO @f OPTIONS USING CLIENT '000' WHERE f = 'A'.`,
  // other clauses
  `${start} INTO @f %_HINTS HDB 'x'.`,
  `${start} INTO @f UP TO 1 ROWS BYPASSING BUFFER.`,
  `${start} INTO TABLE @tab BYPASSING BUFFER.`,
], "SELECT SINGLE, wrong additions behind INTO");

statementVersionFail([
  {abap: `${start} INTO @f BYPASSING BUFFER CONNECTION (con).`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "SELECT SINGLE, CONNECTION behind INTO for key users");

describe("SELECT SINGLE, the tree with additions behind INTO", () => {
  const children = (abap: string) => getStatements(abap, Release.v816)[0].findFirstExpression(Expressions.Select)!
    .getChildren().map(c => c.get().constructor.name);

  it("each addition is a clause of the select", () => {
    const without = children(`${start} INTO @f.`);
    expect(children(`${start} INTO @f PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`))
      .to.deep.equal([...without, "SQLPrivilegedAccess", "DatabaseConnection", "SQLBypassingBuffer"]);
    expect(children(`${start} INTO @f OPTIONS USING CLIENT '000'.`)).to.deep.equal([...without, "SQLOptions"]);
  });
});
