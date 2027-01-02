import {expect} from "chai";
import {runProgram} from "./syntax";
import {getStatements} from "../_utils";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {Select, SelectLoop, With, WithLoop} from "../../../src/abap/2_statements/statements";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {Release} from "../../../src/version";

describe("syntax.ts, columns with a path behind the name of a common table expression", () => {
  const into = " INTO TABLE @DATA(tab).";
  const define = (query: string) =>
    `WITH +c AS ( SELECT f, n FROM ztab ) WITH ASSOCIATIONS ( JOIN MANY TO ONE zother AS _s ON _s~f = +c~f ) ${query}`;

  const parse = (code: string) => getStatements(code, Release.Newest);
  const isRefused = (code: string) => parse(code).some(s => s.get() instanceof Unknown);
  const pathsOf = (code: string) =>
    parse(code)[0].findAllExpressionsRecursive(Expressions.SQLPathForColumn).map(p => p.concatTokens());

  // PATH is replaced, the same is expected as with an alias in front
  const queries = [
    "SELECT PATH FROM +c" + into,
    "SELECT f, PATH AS b FROM +c" + into,
    "SELECT PATH, PATH AS b, f FROM +c" + into,
    "SELECT FROM +c FIELDS PATH, f" + into,
    "SELECT n + PATH AS x FROM +c" + into,
    "SELECT PATH - PATH AS x FROM +c" + into,
    "SELECT ( PATH + 1 ) * 2 AS x FROM +c" + into,
    "SELECT PATH && 'A' AS x FROM +c" + into,
    "SELECT upper( PATH ) AS x FROM +c" + into,
    "SELECT coalesce( f, PATH ) AS x FROM +c" + into,
    "SELECT abs( n + PATH ) AS x FROM +c" + into,
    "SELECT CAST( PATH AS CHAR( 11 ) ) AS x FROM +c" + into,
    "SELECT SUM( PATH ) AS x FROM +c" + into,
    "SELECT COUNT( DISTINCT PATH ) AS x FROM +c" + into,
    "SELECT MAX( PATH - 1 ) AS x FROM +c" + into,
    "SELECT RANK( ) OVER( PARTITION BY PATH ORDER BY f ) AS x FROM +c" + into,
    "SELECT CASE WHEN PATH = 'A' THEN 1 ELSE 2 END AS x FROM +c" + into,
    "SELECT f FROM +c WHERE PATH = 'A' AND PATH IN ( 'A', 'B' ) AND NOT PATH IS NULL" + into,
    "SELECT f FROM +c WHERE PATH + 1 > 5" + into,
    "SELECT f FROM +c ORDER BY f, PATH DESCENDING" + into,
    "SELECT PATH FROM +c GROUP BY PATH HAVING MAX( PATH ) > 'A'" + into,
    "SELECT f FROM +c UNION SELECT PATH FROM +c" + into,
    "SELECT f FROM +c WHERE f IN ( SELECT PATH FROM +c )" + into,
    ", +d AS ( SELECT PATH FROM +c ) SELECT * FROM +d" + into,
    "SELECT PATH FROM +c INTO @DATA(row). ENDWITH.",
  ];
  for (const query of queries) {
    const count = query.split("PATH").length - 1;
    for (const path of ["+c~\\_s-g", "x~\\_s-g", "\\_s-g"]) {
      const code = define(query.replace(/PATH/g, () => path));
      it("fine: " + code, () => {
        expect(isRefused(code)).to.equal(false);
        const type = parse(code)[0].get();
        expect(type instanceof With || type instanceof WithLoop).to.equal(true);
        expect(pathsOf(code)).to.deep.equal(new Array(count).fill(path));
        expect(runProgram(code).map(i => i.getMessage())).to.deep.equal([]);
      });
    }
  }

  const paths = [
    "+c~\\_s\\_t-g",
    "+c~\\_s[ f = 'A' ]-g",
    "+c~\\_s[ INNER WHERE f = @sy-uname ]\\_t[ LEFT OUTER ]-g",
    "+c~\\_s[ INNER MANY TO ONE ]-g",
    "+c~\\_s( p = @sy-uname )-g",
  ];
  for (const path of paths) {
    it("fine: " + path, () => {
      const code = define(`SELECT ${path}, MAX( ${path} ) AS m FROM +c GROUP BY ${path}${into}`);
      expect(isRefused(code)).to.equal(false);
      expect(pathsOf(code)).to.deep.equal([path, path, path]);
      expect(runProgram(code).map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  it("fine: an association exposed with a path, and a longer name with digits", () => {
    const code = "WITH +cte_1 AS ( SELECT * FROM zview ) WITH ASSOCIATIONS ( \\_s ) SELECT +cte_1~\\_s-g FROM +cte_1" + into;
    expect(isRefused(code)).to.equal(false);
    expect(pathsOf(code)).to.deep.equal(["+cte_1~\\_s-g"]);
    expect(runProgram(code).map(i => i.getMessage())).to.deep.equal([]);
  });

  const refused = [
    "SELECT +c ~\\_s-g FROM +c",
    "SELECT +c~ \\_s-g FROM +c",
    "SELECT + c~\\_s-g FROM +c",
    "SELECT ++c~\\_s-g FROM +c",
    "SELECT +c~\\_s -g FROM +c",
    "SELECT +c~\\_s- g FROM +c",
    "SELECT +c~\\_s-* FROM +c",
    "SELECT +c~\\_s FROM +c",
    "SELECT upper(+c~\\_s-g ) AS x FROM +c",
  ];
  for (const query of refused) {
    it("refused: " + query, () => {
      expect(isRefused(define(query + into))).to.equal(true);
    });
  }

  const positions = [
    "SELECT PATH FROM +c" + into,
    "SELECT f, n + PATH AS x FROM +c" + into,
    "SELECT upper( PATH ) AS x FROM +c" + into,
    "SELECT MAX( PATH ) AS x FROM +c" + into,
    "SELECT f FROM +c ORDER BY PATH" + into,
    "SELECT f FROM +c UNION SELECT PATH FROM +c" + into,
    ", +d AS ( SELECT PATH FROM +c ) SELECT * FROM +d" + into,
    "SELECT PATH FROM +c INTO @DATA(row). ENDWITH.",
  ];
  for (const position of positions) {
    const using = (name: string) => {
      const code = define(position.replace("PATH", () => `+c~\\_s[ f = @${name} ]-g`));
      expect(isRefused(code)).to.equal(false);
      return runProgram("DATA known TYPE c LENGTH 10.\n" + code).map(i => i.getMessage());
    };
    it("host variable in the filter: " + position, () => {
      expect(using("known")).to.deep.equal([]);
      expect(using("nope")).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

  it("the inline declaration can be used, the type of the column is not known", () => {
    const code = define("SELECT +c~\\_s-g AS g, f FROM +c" + into)
      + "\nDATA int TYPE i.\nLOOP AT tab INTO DATA(row).\n  int = row-g.\n  WRITE row-g.\nENDLOOP.";
    expect(runProgram(code).map(i => i.getMessage())).to.deep.equal([]);
  });

  it("calculations without a path and columns of the common table expression are read as before", () => {
    const code = define("SELECT +c~f, n + +c~n AS x, MAX( +c~n ) AS y FROM +c WHERE +c~f = 'A' GROUP BY +c~f, n" + into);
    expect(isRefused(code)).to.equal(false);
    expect(pathsOf(code)).to.deep.equal([]);
    const fields = parse(code)[0].findAllExpressionsRecursive(Expressions.SQLFieldName).map(f => f.concatTokens());
    expect(fields).to.include("+c~f");
    expect(fields).to.include("+c~n");
  });

  it("SELECT, a path as the argument of a function and an aggregate", () => {
    const code = "SELECT upper( \\_s-g ) AS x, MAX( ztab~\\_s-n ) AS y FROM ztab GROUP BY \\_s-g" + into;
    expect(parse(code)[0].get()).to.be.instanceof(Select);
    expect(pathsOf(code)).to.deep.equal(["\\_s-g", "ztab~\\_s-n", "\\_s-g"]);
    expect(parse("SELECT upper( \\_s-g ) AS x FROM ztab INTO @DATA(x).\nENDSELECT.")[0].get()).to.be.instanceof(SelectLoop);
  });
});
