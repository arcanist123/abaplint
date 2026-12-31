import {expect} from "chai";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import * as Statements from "../../../src/abap/2_statements/statements";
import {parse, statementExpectFail, statementType} from "../_utils";

// "#" is a subquery with two columns
const expand = (code: string) => code.replace(/#/g, "SELECT f, g FROM zother");
const where = (condition: string) => expand(`SELECT f FROM ztab WHERE ${condition} INTO TABLE @DATA(tab).`);

const lists = [
  "( f, g ) IN ( ( 'A', 'B' ), ( 'C', 'D' ) )",
  "( f, g ) IN ( ( 'A', 'B' ) )",
  "( f, g, n ) IN ( ( 'A', 'B', 1 ), ( 'C', 'D', -1 ) )",
  "( f,g ) IN ( ( 'A','B' ),( 'C','D' ) )",
  "( f , g ) IN ( ( 'A' , 'B' ) , ( 'C' , 'D' ) )",
  "( ztab~f, ztab~g ) IN ( ( @x, @y ), ( 'C', @y ) )",
  "( f, g ) IN ( ( @x,@y ) )",
  "( f, g ) IN ( ( @s-f, @( y ) ), ( @( x ), 'B' ) )",
  "( f, n + 1 ) IN ( ( 'A', 5 ) )",
  "( f, ( n + 1 ) * 2 ) IN ( ( ( 'A' ), ( 5 ) ) )",
  "( f, n ) IN ( ( 'A', n + 1 ), ( upper( f ), - n ) )",
  "( upper( f ), - n ) IN ( ( 'A', 1 ) )",
  "( f && g, abs( n ) ) IN ( ( 'A', int4`5` ) )",
  "( @x, g ) IN ( ( 'A', 'B' ) )",
  "( 'A', g ) IN ( ( 'A', 'B' ) )",
  "( CASE WHEN n = 1 THEN 'A' ELSE 'B' END, g ) IN ( ( 'A', 'B' ) )",
  "NOT ( f, g ) IN ( ( 'A', 'B' ) )",
  "NOT ( ( f, g ) IN ( ( 'A', 'B' ) ) )",
  "( f, n ) IN ( ( 'A', @( n + 1 ) ), ( 'B', @( n + 1 ) * 2 ) )",
  "( ( f, g ) IN ( ( 'A', 'B' ) ) AND n = 1 ) OR f = 'C'",
  "n = 1 AND ( f, g ) IN ( ( 'A', 'B' ) ) AND ( ( f, g ) IN ( # ) OR ( f = 'A' ) )",
  "( f, g ) IN ( # )",
  "( f, g ) IN ( ( # ) )",
  "( f, g ) IN ( # ORDER BY f )",
  "( f, g ) IN ( # ORDER BY f UP TO 2 ROWS )",
  "( f, g ) IN ( # UNION # )",
  "( f, g ) IN ( # GROUP BY f, g )",
  "( f, g ) IN ( SELECT FROM zother FIELDS f, g WHERE n = 1 )",
  "( f, g ) = ( # )",
  "( f, g ) EQ ( # )",
  "( f, g ) <> ( # )",
  "( f, g ) NE SOME ( # )",
  "( f, g ) = ANY ( # )",
  "( f, g ) <> ALL ( # )",
  "( f, g ) = ( # ORDER BY f UP TO 1 ROWS )",
];

const columns = [
  "( f ) IN ( SELECT f FROM zother )",
  "( f ) NOT IN ( SELECT f FROM zother )",
  "( f ) IN ( 'A', 'B' )",
  "( f ) IN @range",
  "( ztab~f ) = ( SELECT f FROM zother )",
  "( f ) = 'A'",
  "( f ) LIKE 'A%'",
  "( n ) BETWEEN 1 AND 2",
  "( f ) IS NOT NULL",
  "( n ) + 1 > 2",
  "NOT ( ( f ) = 'A' AND ( ( g ) = 'B' ) )",
];

statementType([...lists, ...columns].map(where), "operands in parentheses in front of a comparison", Statements.Select);

statementType([
  "SELECT SINGLE f FROM ztab WHERE ( f, g ) IN ( ( 'A', 'B' ) ) INTO @DATA(row).",
  "SELECT f FROM ztab GROUP BY f HAVING ( f, SUM( n ) ) IN ( ( 'A', 1 ) ) INTO TABLE @DATA(tab).",
  "SELECT f FROM ztab GROUP BY f HAVING ( f, SUM( n ) ) IN ( # ) INTO TABLE @DATA(tab).",
  "SELECT a~f FROM ztab AS a INNER JOIN zother AS b ON ( a~f, a~g ) IN ( ( b~f, b~g ) ) INTO TABLE @DATA(tab).",
  "SELECT CASE WHEN ( f, g ) IN ( ( 'A', 'B' ) ) THEN 'X' END AS x FROM ztab INTO TABLE @DATA(tab).",
  "SELECT f FROM ztab WHERE f IN ( SELECT f FROM zother WHERE ( f, g ) IN ( # ) ) INTO TABLE @DATA(tab).",
].map(expand), "list of operands, SELECT", Statements.Select);

statementType([
  "SELECT f FROM ztab WHERE ( f, g ) IN ( ( 'A', 'B' ) ) INTO @DATA(row).",
  "SELECT f FROM ztab WHERE ( f, g ) IN ( # ) INTO @DATA(row).",
].map(expand), "list of operands, SELECT loop", Statements.SelectLoop);

statementType([
  "DELETE FROM ztab WHERE ( f, g ) IN ( ( 'A', 'B' ) ).",
  "DELETE FROM ztab WHERE ( f, g ) IN ( # ).",
  "DELETE FROM ztab WHERE ( f ) = 'A'.",
].map(expand), "list of operands, DELETE", Statements.DeleteDatabase);

statementType([
  "UPDATE ztab SET n = 1 WHERE ( f, g ) IN ( ( 'A', 'B' ) ).",
  "UPDATE ztab SET n = 1 WHERE ( f, g ) IN ( # ).",
].map(expand), "list of operands, UPDATE", Statements.UpdateDatabase);

statementType([
  `WITH +c AS ( SELECT f, g FROM ztab WHERE ( f, g ) IN ( ( 'A', 'B' ) ) )
    SELECT f FROM +c AS a WHERE ( a~f, g ) IN ( SELECT f, g FROM +c ) INTO TABLE @DATA(tab).`,
], "list of operands, WITH", Statements.With);

statementExpectFail([
  "( f, g ) IN ( 'A', 'B' )",
  "( f, g ) IN ( ( 'A' ) )",
  "( f ) IN ( ( 'A' ), ( 'B' ) )",
  "( f, g ) IN @range",
  "( f, g ) IN ( )",
  "( f, g ) NOT IN ( ( 'A', 'B' ) )",
  "( f, g ) NOT IN ( # )",
  "( f, g ) = ( 'A', 'B' )",
  "( f, g ) = ( ( 'A', 'B' ) )",
  "( f, g ) > ( # )",
  "( f, g ) > ANY ( # )",
  "( f, g ) LIKE 'A%'",
  "( f, g )",
  "( f g ) IN ( ( 'A', 'B' ) )",
  "( f, ) IN ( ( 'A', 'B' ) )",
  "( f AS x, g ) IN ( ( 'A', 'B' ) )",
  "(f, g) IN ( ( 'A', 'B' ) )",
  "( f, g ) IN (( 'A', 'B' ))",
  "( f, g ) IN ( ('A', 'B'), ('C', 'D') )",
].map(where), "list of operands, not possible");

describe("list of operands in a condition, tree", () => {
  const first = (code: string) => parse(where(code)).getStatements()[0];

  it("other conditions keep their nodes", () => {
    for (const code of ["( f = 'A' ) AND ( g = 'B' OR ( n = 1 ) )", "f IN ( 'A', 'B' )", "(name)", "NOT ( f IN ( # ) )"]) {
      const statement = first(code);
      expect(statement.get(), code).to.be.instanceof(Statements.Select);
      expect(statement.findAllExpressions(Expressions.SQLCompareList).length, code).to.equal(0);
      expect(statement.findAllExpressions(Expressions.SQLCompare).length, code).to.be.greaterThan(0);
    }
  });

  it("lists and rows", () => {
    const list = first("( ( f, n + 1 ) IN ( ( 'A', 1 ), ( 'B', 2 ) ) )").findFirstExpression(Expressions.SQLCompareList);
    expect(list?.findDirectExpressions(Expressions.SQLOperandList).map(l => l.concatTokens()))
      .to.deep.equal(["( f, n + 1 )", "( 'A', 1 )", "( 'B', 2 )"]);
  });
});

describe("deeply nested parentheses in a condition", () => {
  const depth = 40;
  const nest = (inner: string, open = "( ", close = " )") => open.repeat(depth) + inner + close.repeat(depth);

  it("conditions, lists and errors", () => {
    const valid = [nest("f = 'A'"), nest("( f, g ) IN ( ( 'A', 'B' ) )"), nest("f = 'A'", "( ", " AND n = 1 )"),
      `( ${nest("n")}, g ) IN ( ( 1, 'B' ) )`];
    for (const code of valid) {
      expect(parse(where(code)).getStatements()[0].get(), code).to.be.instanceof(Statements.Select);
    }
    for (const code of [nest("f = = 'A'"), nest("( f, g ) IN 'A'"), nest("f, g")]) {
      expect(parse(where(code)).getStatements()[0].get(), code).to.not.be.instanceof(Statements.Select);
    }
  }).timeout(2000);
});
