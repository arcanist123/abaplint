import {expect} from "chai";
import {parse} from "../_utils";
import {Config} from "../../../src/config";
import {Integer, SQLAsName, SQLFieldName} from "../../../src/abap/2_statements/expressions";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";

function firstStatement(abap: string) {
  return parse(abap, Config.getDefault()).getStatements()[0];
}

/** the alias names, columns and numbers of the first statement, in source order */
function find(abap: string): {names: string[], columns: string[], numbers: string[]} {
  const statement = firstStatement(abap);
  expect(statement.get()).to.not.be.instanceof(Unknown, abap);
  return {
    names: statement.findAllExpressions(SQLAsName).map(e => e.concatTokens()),
    columns: statement.findAllExpressions(SQLFieldName).map(e => e.concatTokens()),
    numbers: statement.findAllExpressions(Integer).map(e => e.concatTokens()),
  };
}

const MAX = "123456789012345678901234567890";

describe("ABAP SQL, alias names with digits only", () => {

  for (const name of ["1", "01", "0", "123", MAX, "!1", "/foo/1", "1-2", "1-a", "a-1", "a-1-2", "/foo/1-2", "1a", "_1", "1_", "a-b"]) {
    it(`alias of a column, ${name}`, () => {
      expect(find(`SELECT n AS ${name} FROM ztab INTO CORRESPONDING FIELDS OF TABLE tab.`))
        .to.deep.equal({names: [name], columns: ["n"], numbers: []});
      expect(find(`SELECT n AS ${name} m AS 2 UP TO 3 ROWS FROM ztab INTO CORRESPONDING FIELDS OF TABLE tab.`))
        .to.deep.equal({names: [name, "2"], columns: ["n", "m"], numbers: ["3"]});
      expect(find(`SELECT n AS ${name}, m AS 2 FROM ztab INTO CORRESPONDING FIELDS OF TABLE @tab.`))
        .to.deep.equal({names: [name, "2"], columns: ["n", "m"], numbers: []});
    });
  }

  const columns: {sql: string, columns: string[], numbers: string[]}[] = [
    {sql: "5 AS 1", columns: [], numbers: ["5"]},
    {sql: "n + 5 AS 1", columns: ["n"], numbers: ["5"]},
    {sql: "( n ) AS 1", columns: ["n"], numbers: []},
    {sql: "m,( n ) AS 1", columns: ["m", "n"], numbers: []},
    {sql: "SUM( n ) AS 1", columns: ["n"], numbers: []},
    {sql: "abs( n ) AS 1", columns: ["n"], numbers: []},
    {sql: "CASE n WHEN 2 THEN 3 END AS 1", columns: ["n"], numbers: ["2", "3"]},
    {sql: "CAST( n AS DEC( 10, 2 ) ) AS 1", columns: ["n"], numbers: ["10", "2"]},
    {sql: "@var AS 1", columns: [], numbers: []},
    {sql: "DISTINCT n AS 1", columns: ["n"], numbers: []},
  ];
  for (const c of columns) {
    it(`SELECT ${c.sql}`, () => {
      expect(find(`SELECT ${c.sql} FROM ztab INTO TABLE @tab.`)).to.deep.equal({names: ["1"], columns: c.columns, numbers: c.numbers});
    });
  }

  it("a subtraction behind the alias is not a part of it", () => {
    expect(find("SELECT n AS a -1 FROM ztab INTO TABLE tab.")).to.deep.equal({names: ["a"], columns: ["n"], numbers: ["1"]});
  });

  const statements: {abap: string, names: string[]}[] = [
    {abap: "SELECT 1~n FROM ztab AS 1 WHERE 1~n = 5 INTO TABLE @tab.", names: ["1"]},
    {abap: "SELECT 1~n, 2~m FROM ztab AS 1 INNER JOIN zother AS 2 ON 1~n = 2~n INTO TABLE @tab.", names: ["1", "2"]},
    {abap: "SELECT 1~x FROM @itab AS 1 INTO TABLE @tab.", names: ["1"]},
    {abap: "SELECT n AS 1 FROM ztab UNION SELECT m AS 1 FROM ztab ORDER BY 1 INTO TABLE @tab.", names: ["1", "1"]},
    {abap: "SELECT f FROM ztab WHERE EXISTS ( SELECT n AS 1 FROM zother ) INTO TABLE @tab.", names: ["1"]},
    {abap: "INSERT ztab FROM ( SELECT n, m AS 1 FROM zother ).", names: ["1"]},
    {abap: "WITH +a AS ( SELECT n AS 1 FROM ztab ) SELECT * FROM +a INTO TABLE @tab.", names: ["1"]},
    {abap: "WITH +a AS ( SELECT * FROM zview AS b ) WITH ASSOCIATIONS ( b~\\_foo AS 1 ) SELECT * FROM +a INTO TABLE @tab.",
      names: ["b", "1"]},
    {abap: "SELECT id FROM HIERARCHY( SOURCE zview AS 2 CHILD TO PARENT ASSOCIATION _rel START WHERE id = 'A' ) AS 1 INTO TABLE @tab.",
      names: ["2", "1"]},
  ];
  for (const s of statements) {
    it(s.abap, () => {
      expect(find(s.abap).names).to.deep.equal(s.names);
    });
  }

  for (const name of [MAX + "1", "-1", "+1", "'1'", "1*", "1~2", "(1)", "@1"]) {
    it(`not a name, ${name}`, () => {
      expect(firstStatement(`SELECT n AS ${name} FROM ztab INTO TABLE @tab.`).get()).to.be.instanceof(Unknown);
    });
  }

});
