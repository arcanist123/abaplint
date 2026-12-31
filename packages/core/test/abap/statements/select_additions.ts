import {expect} from "chai";
import {getStatements, statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {LanguageVersion, Release} from "../../../src/version";

const start = "SELECT f FROM ztab WHERE f = 'A'";
const cte = "WITH +a AS ( SELECT f FROM ztab ) SELECT f FROM +a";

statementType([
  // the obsolete additions behind a trailing INTO, PRIVILEGED ACCESS is the first one
  `${start} INTO TABLE @t BYPASSING BUFFER.`,
  `${start} INTO TABLE @t CONNECTION (con).`,
  `${start} INTO TABLE @t PRIVILEGED ACCESS.`,
  `${start} INTO TABLE @t CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO TABLE @t BYPASSING BUFFER CONNECTION (con).`,
  `${start} INTO TABLE @t PRIVILEGED ACCESS BYPASSING BUFFER.`,
  `${start} INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO TABLE @t CONNECTION default.`,
  `${start} INTO TABLE @t CONNECTION ('X').`,
  // UP TO and OFFSET at any position
  `${start} INTO TABLE @t UP TO 5 ROWS CONNECTION (con).`,
  `${start} INTO TABLE @t PRIVILEGED ACCESS UP TO 5 ROWS.`,
  `${start} INTO TABLE @t UP TO @( n + 1 ) ROWS CONNECTION (con) BYPASSING BUFFER.`,
  `${start} ORDER BY f INTO TABLE @t CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER OFFSET 5.`,
  `${start} ORDER BY f INTO TABLE @t OFFSET 5 BYPASSING BUFFER CONNECTION (con) UP TO 5 ROWS.`,
  `${start} ORDER BY f INTO TABLE @t PRIVILEGED ACCESS OFFSET @n CONNECTION (con) UP TO 5 ROWS.`,
  `${start} ORDER BY f INTO TABLE @t OFFSET 5 CONNECTION (con).`,
  // OPTIONS
  `${start} INTO TABLE @t OPTIONS USING CLIENT '000'.`,
  `${start} INTO TABLE @t UP TO 5 ROWS OPTIONS USING CLIENT @client CONNECTION (con).`,
  `${start} ORDER BY f INTO TABLE @t OFFSET 5 UP TO 5 ROWS OPTIONS PRIVILEGED ACCESS.`,
  // targets
  `${start} INTO CORRESPONDING FIELDS OF TABLE @t CONNECTION (con) BYPASSING BUFFER UP TO 5 ROWS.`,
  `${start} APPENDING TABLE @t CONNECTION (con).`,
  `${start} INTO TABLE @DATA(d) CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO TABLE NEW @DATA(d) CONNECTION (con) UP TO 5 ROWS.`,
  `${start} INTO TABLE @t EXTENDED RESULT @res PRIVILEGED ACCESS CONNECTION (con) UP TO 5 ROWS.`,
  `${start} INTO TABLE @DATA(d) CREATING LOCATOR FOR ALL COLUMNS CONNECTION (con) UP TO 5 ROWS.`,
  `${start} INTO TABLE @connection CONNECTION (con) UP TO 5 ROWS.`,
  `${start} INTO TABLE @offset UP TO 5 ROWS CONNECTION (con).`,
  // clauses in front of INTO
  `SELECT f FROM ztab FOR ALL ENTRIES IN @a WHERE f = @a-f INTO TABLE @t CONNECTION (con) UP TO 5 ROWS.`,
  `SELECT f FROM ztab FOR ALL ENTRIES IN @a WHERE f = @a-f INTO TABLE @t UP TO 5 ROWS OPTIONS USING CLIENT '000'.`,
  `${start} GROUP BY f HAVING f = 'A' INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER.`,
  `${start} ORDER BY PRIMARY KEY INTO TABLE @t CONNECTION (con) UP TO 5 ROWS.`,
  `${start} %_HINTS HDB 'x' INTO TABLE @t CONNECTION (con) BYPASSING BUFFER.`,
  `SELECT f FROM ztab USING CLIENT '000' WHERE f = 'A' INTO TABLE @t CONNECTION (con) UP TO 5 ROWS.`,
  `SELECT FROM ztab FIELDS f WHERE f = 'A' INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con) UP TO 5 ROWS.`,
  `SELECT DISTINCT f FROM ztab WHERE f = 'A' INTO TABLE @t CONNECTION (con) UP TO 5 ROWS.`,
  `SELECT ('F') FROM ('ZTAB') WHERE ('X') INTO TABLE @t CONNECTION (con) UP TO 5 ROWS.`,
  // aggregates are no loop
  `SELECT COUNT( * ) FROM ztab WHERE f = 'A' INTO @n CONNECTION (con).`,
  `SELECT COUNT( * ) FROM ztab WHERE f = 'A' INTO @n PRIVILEGED ACCESS BYPASSING BUFFER.`,
  `SELECT COUNT( * ) FROM ztab WHERE f = 'A' INTO @n CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER.`,
  `SELECT COUNT( * ) FROM ztab WHERE f = 'A' INTO @n UP TO 5 ROWS OPTIONS USING CLIENT '000'.`,
  `SELECT COUNT( * ) FROM ztab CONNECTION (con) UP TO 5 ROWS.`,
  `SELECT COUNT( * ) FROM ztab INTO n UP TO 5 ROWS CONNECTION (con) WHERE f = 'A'.`,
  // without WHERE
  `SELECT f FROM ztab INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con) UP TO 5 ROWS.`,
  `SELECT f FROM ztab INTO TABLE @t CONNECTION (con) BYPASSING BUFFER UP TO 5 ROWS.`,
  `SELECT f FROM ztab INTO TABLE @t UP TO 5 ROWS OPTIONS USING CLIENT '000'.`,
  `SELECT f FROM ztab ORDER BY f INTO TABLE @t CONNECTION (con) UP TO 5 ROWS OFFSET 5.`,
  // INTO in front of the other clauses
  `SELECT f FROM ztab INTO TABLE t CONNECTION (con) BYPASSING BUFFER WHERE f = 'A'.`,
  `SELECT f FROM ztab INTO TABLE t UP TO 5 ROWS CONNECTION (con) BYPASSING BUFFER WHERE f = 'A' %_HINTS HDB 'x'.`,
  `SELECT f FROM ztab INTO TABLE t CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER FOR ALL ENTRIES IN a WHERE f = a-f.`,
  `SELECT f FROM ztab INTO TABLE @t CONNECTION (con) BYPASSING BUFFER UP TO 5 ROWS GROUP BY f.`,
  `SELECT f FROM ztab INTO TABLE @t UP TO 5 ROWS CONNECTION (con) ORDER BY f.`,
  `SELECT f FROM ztab UP TO 5 ROWS INTO TABLE t CONNECTION (con) WHERE f = 'A'.`,
  // in front of INTO
  `SELECT f FROM ztab CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER INTO TABLE t WHERE f = 'A'.`,
  // INTO in front of FROM
  `SELECT f INTO TABLE t CONNECTION (con) BYPASSING BUFFER UP TO 5 ROWS FROM ztab.`,
  `SELECT f INTO TABLE t UP TO 5 ROWS CONNECTION (con) FROM ztab BYPASSING BUFFER WHERE f = 'A'.`,
  `SELECT f INTO TABLE t FROM ztab CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER WHERE f = 'A'.`,
  `SELECT f BYPASSING BUFFER UP TO 5 ROWS INTO TABLE t FROM ztab.`,
  `SELECT f UP TO 5 ROWS CONNECTION (con) BYPASSING BUFFER INTO TABLE t FROM ztab.`,
], "SELECT, additions behind INTO", Statements.Select);

statementType([
  `${start} INTO TABLE @t BYPASSING BUFFER PACKAGE SIZE 5.`,
  `${start} INTO TABLE @t PACKAGE SIZE @n CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con) PACKAGE SIZE 5 UP TO 5 ROWS BYPASSING BUFFER.`,
  `${start} ORDER BY f INTO TABLE @t PRIVILEGED ACCESS UP TO 5 ROWS PACKAGE SIZE 5 OFFSET 5 CONNECTION (con).`,
  `${start} INTO TABLE @t UP TO 5 ROWS PACKAGE SIZE 5.`,
  `${start} INTO TABLE @t PACKAGE SIZE 5 OPTIONS USING CLIENT '000'.`,
  `${start} INTO TABLE @t PACKAGE SIZE 5 UP TO 5 ROWS OPTIONS USING CLIENT '000'.`,
  `${start} INTO TABLE @t EXTENDED RESULT @res PACKAGE SIZE 5 CONNECTION (con).`,
  `${start} APPENDING CORRESPONDING FIELDS OF TABLE @t PRIVILEGED ACCESS PACKAGE SIZE 5 BYPASSING BUFFER.`,
  `SELECT f FROM ztab FOR ALL ENTRIES IN @a WHERE f = @a-f INTO TABLE @t CONNECTION (con) PACKAGE SIZE 5.`,
  `SELECT f FROM ztab INTO TABLE @t PRIVILEGED ACCESS PACKAGE SIZE 5.`,
  `SELECT f FROM ztab INTO TABLE t CONNECTION (con) PACKAGE SIZE n WHERE f = 'A'.`,
  `SELECT f FROM ztab INTO TABLE t BYPASSING BUFFER PACKAGE SIZE 5 UP TO 5 ROWS CONNECTION (con) WHERE f = 'A'.`,
  `SELECT f FROM ztab CONNECTION (con) PACKAGE SIZE 5 INTO TABLE t WHERE f = 'A'.`,
  `SELECT f INTO TABLE t CONNECTION (con) PACKAGE SIZE 5 BYPASSING BUFFER FROM ztab.`,
  `SELECT f PACKAGE SIZE 5 CONNECTION (con) INTO TABLE t FROM ztab.`,
  `${start} INTO @f CONNECTION (con).`,
  `${start} INTO @f CONNECTION (con) BYPASSING BUFFER UP TO 5 ROWS.`,
  `${start} INTO @f PRIVILEGED ACCESS CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER.`,
  `${start} ORDER BY f INTO @f OFFSET 5 CONNECTION (con) UP TO 5 ROWS.`,
  `${start} INTO @f UP TO 5 ROWS OPTIONS USING CLIENT '000'.`,
  `${start} INTO (@f) CONNECTION (con) UP TO 5 ROWS.`,
  `${start} INTO @DATA(d) CONNECTION (con) BYPASSING BUFFER.`,
  `${start} INTO CORRESPONDING FIELDS OF @row UP TO 5 ROWS CONNECTION (con).`,
  `SELECT f FROM ztab INTO f CONNECTION (con) BYPASSING BUFFER UP TO 5 ROWS WHERE f = 'A'.`,
  `SELECT f INTO f CONNECTION (con) UP TO 5 ROWS FROM ztab WHERE f = 'A'.`,
  `SELECT f COUNT( * ) FROM ztab INTO (f, n) CONNECTION (con) UP TO 5 ROWS GROUP BY f.`,
  // the work area is the one of TABLES
  `SELECT * FROM ztab CONNECTION (con).`,
  `SELECT * FROM ztab CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER.`,
  `SELECT * FROM ztab BYPASSING BUFFER PACKAGE SIZE 5 UP TO 5 ROWS CONNECTION (con) WHERE f = 'A'.`,
  `SELECT * CONNECTION (con) BYPASSING BUFFER FROM ztab.`,
], "SELECT loop, additions behind INTO", Statements.SelectLoop);

statementType([
  `${cte} INTO TABLE @t CONNECTION (con).`,
  `${cte} INTO TABLE @t CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER.`,
  `${cte} WHERE f = 'A' INTO TABLE @t PRIVILEGED ACCESS UP TO 5 ROWS CONNECTION (con).`,
  `${cte} ORDER BY f INTO TABLE @t OFFSET 5 CONNECTION (con) UP TO 5 ROWS.`,
  `${cte} INTO TABLE @t UP TO 5 ROWS OPTIONS USING CLIENT '000'.`,
], "WITH, additions behind INTO", Statements.With);

statementType([
  `${cte} INTO TABLE @t PACKAGE SIZE 5 CONNECTION (con).`,
  `${cte} WHERE f = 'A' INTO TABLE @t CONNECTION (con) PACKAGE SIZE 5.`,
  `${cte} INTO TABLE @t PACKAGE SIZE 5 UP TO 5 ROWS OPTIONS USING CLIENT '000'.`,
  `${cte} INTO @f CONNECTION (con).`,
  `${cte} INTO @f PRIVILEGED ACCESS UP TO 5 ROWS BYPASSING BUFFER.`,
], "WITH loop, additions behind INTO", Statements.WithLoop);

statementExpectFail([
  // PRIVILEGED ACCESS is the first one
  `${start} INTO TABLE @t CONNECTION (con) PRIVILEGED ACCESS.`,
  `${start} INTO TABLE @t UP TO 5 ROWS PRIVILEGED ACCESS.`,
  `${start} INTO TABLE @t PACKAGE SIZE 5 PRIVILEGED ACCESS.`,
  // OPTIONS is the last one, and excludes the obsolete additions
  `${start} INTO TABLE @t OPTIONS USING CLIENT '000' UP TO 5 ROWS.`,
  `${start} INTO TABLE @t OPTIONS USING CLIENT '000' PACKAGE SIZE 5.`,
  `${start} INTO TABLE @t UP TO 5 ROWS BYPASSING BUFFER OPTIONS USING CLIENT '000'.`,
  `${start} INTO TABLE @t CONNECTION (con) OPTIONS USING CLIENT '000' UP TO 5 ROWS.`,
  `${start} INTO TABLE @t PRIVILEGED ACCESS OPTIONS USING CLIENT '000'.`,
  // twice
  `${start} INTO TABLE @t UP TO 5 ROWS CONNECTION (con) UP TO 5 ROWS.`,
  `${start} INTO TABLE @t BYPASSING BUFFER UP TO 5 ROWS BYPASSING BUFFER.`,
  `${start} INTO TABLE @t CONNECTION (con) UP TO 5 ROWS CONNECTION (con).`,
  `${start} INTO TABLE @t PACKAGE SIZE 5 UP TO 5 ROWS PACKAGE SIZE 5.`,
  // PACKAGE SIZE needs a table
  `${start} INTO @f PACKAGE SIZE 5.`,
  `${start} INTO @f CONNECTION (con) PACKAGE SIZE 5.`,
  `SELECT f INTO f CONNECTION (con) PACKAGE SIZE 5 FROM ztab.`,
  // other clauses
  `${start} INTO TABLE @t CONNECTION (con) %_HINTS HDB 'x'.`,
  `${start} INTO TABLE @t CONNECTION (con) EXTENDED RESULT @res.`,
  `SELECT f FROM ztab INTO TABLE t PRIVILEGED ACCESS WHERE f = 'A'.`,
  `SELECT f FROM ztab INTO f FOR ALL ENTRIES IN a UP TO 5 ROWS WHERE f = a-f.`,
], "SELECT, wrong additions behind INTO");

statementVersionFail([
  {abap: `${start} INTO TABLE @t CONNECTION (con) UP TO 5 ROWS.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "SELECT, CONNECTION behind INTO for key users");

describe("SELECT, the tree with additions behind INTO", () => {
  const children = (abap: string) => getStatements(abap, Release.v816)[0].findFirstExpression(Expressions.Select)!
    .getChildren().map(c => c.get().constructor.name);

  it("each addition is a clause of the select", () => {
    const without = children(`${start} INTO TABLE @t.`);
    expect(children(`${start} INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con) UP TO 5 ROWS PACKAGE SIZE 5 BYPASSING BUFFER.`))
      .to.deep.equal([...without, "SQLPrivilegedAccess", "DatabaseConnection", "SQLUpTo", "SQLPackageSize", "SQLBypassingBuffer"]);
    expect(children(`${start} INTO TABLE @t UP TO 5 ROWS OPTIONS USING CLIENT '000'.`))
      .to.deep.equal([...without, "SQLUpTo", "SQLOptions"]);
  });
});
