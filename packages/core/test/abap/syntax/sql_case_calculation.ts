import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ABAPFile} from "../../../src/abap/abap_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {StructureType, TableType} from "../../../src/abap/types/basic";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {Expression} from "../../../src/abap/2_statements/combi";
import {ExpressionNode} from "../../../src/abap/nodes";

function field(name: string, attributes: string): string {
  return `<DD03P><FIELDNAME>${name}</FIELDNAME>${attributes}</DD03P>`;
}

const table = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <DD02V><TABNAME>ZTAB</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>TRANSP</TABCLASS></DD02V>
  <DD03P_TABLE>
   ${field("F", "<KEYFLAG>X</KEYFLAG><INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>")}
   ${field("G", "<INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>")}
   ${field("N", "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>")}
   ${field("M", "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>")}
   ${field("T", "<INTTYPE>X</INTTYPE><INTLEN>000001</INTLEN><DATATYPE>INT1</DATATYPE><LENG>000003</LENG>")}
   ${field("B", "<INTTYPE>8</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>INT8</DATATYPE><LENG>000019</LENG>")}
   ${field("D", "<INTTYPE>P</INTTYPE><INTLEN>000006</INTLEN><DATATYPE>DEC</DATATYPE><LENG>000010</LENG><DECIMALS>000002</DECIMALS>")}
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

const filename = "zfoobar.prog.abap";
const data = `DATA i TYPE i.
DATA c TYPE c LENGTH 10.
DATA ref TYPE REF TO i.
DATA: BEGIN OF struc, a TYPE i, END OF struc.
`;

function buildRegistry(statement: string): Registry {
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version: "v816"}, rules: {parser_error: true, structure: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile(filename, data + statement));
  reg.addFile(new MemoryFile("ztab.tabl.xml", table)).parse();
  return reg;
}

function issues(statement: string): string[] {
  return buildRegistry(statement).findIssues().map(i => i.getKey() + ": " + i.getMessage());
}

function select(column: string): string {
  return `SELECT ${column} AS p FROM ztab INTO TABLE @DATA(v).`;
}

function typeOf(column: string): AbstractType | undefined {
  const reg = buildRegistry(select(column));
  const obj = reg.getObject("PROG", "ZFOOBAR") as ABAPObject;
  const type = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename)?.findVariable("v")?.getType();
  return ((type as TableType).getRowType() as StructureType).getComponentByName("p");
}

/** the nodes of the first one of the type, each with its text */
function nodes(column: string, type: new () => Expression): string[] {
  const file = (buildRegistry(select(column)).getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0] as ABAPFile;
  const statement = file.getStatements().find(s => s.get() instanceof Statements.Select);
  return (statement?.findFirstExpression(type)?.getChildren() || []).map(c =>
    (c instanceof ExpressionNode ? c.get().constructor.name + " " : "") + c.concatTokens());
}

function condition(text: string): string {
  return "CASE WHEN " + text + " THEN 1 END";
}

function result(text: string): string {
  return "CASE WHEN n > 1 THEN " + text + " END";
}

describe("ABAP SQL, a calculation without a sign in CASE", () => {

  describe("possible", () => {
    const conditions = ["n > m", "n > m + 1", "n > abs( m ) + 1", "n > m + abs( n )", "n > abs( m ) * abs( n ) - m",
      "n > CAST( m AS INT4 ) * 2",
      "SUM( n ) > SUM( m ) + 1", "SUM( n ) > 1 + SUM( m )", "n > @i + 1", "n > 1 + @i", "n > m + @i", "n > @i + @i",
      "n > @struc-a + abs( m )",
      "n > @( i + 1 ) * m", "n > m + @( i + 1 )", "n > - m + @( i + 1 )", "n > @ref->* + abs( m )", "n > m + ( n + 1 )",
      "n > m * ( 2 * ( @i + 1 ) )", "n > @i - ( - n )", "n > ztab~m + ztab~n", "n > m - -1", "n > -5 + abs( m )",
      "n > m -n", "n > @i -m", "n > abs( m ) -n", "n > m -abs( n )", "n > CASE WHEN m > 1 THEN 1 END + 1",
      "n > m + CASE m WHEN 1 THEN 1 END",
      "n > INT4`5`", "n > INT4`5` + m", "n > m + INT4`5`", "f = g && 'x'", "f = 'x' && g", "f = @c && g", "f = g && @c && 'x'",
      "f = g && CHAR`x`", "f = g && ( 'x' && f )", "f = ( g && 'x' ) && @c",
      "n BETWEEN m + 1 AND m * 2", "n BETWEEN abs( m ) AND 5", "n BETWEEN 1 AND abs( m ) AND m > 1",
      "n NOT BETWEEN @i + m AND ( m + 1 ) * 2",
      "n BETWEEN 1 AND CASE WHEN m > 1 THEN 1 END + 1", "n > m + abs( n ) AND m < n + @i OR n = 1", "NOT n > m + abs( n )",
      "( n > m + abs( n ) )", "n = abs( m ) + 1 OR ( n <> m * @i AND m > 1 )"];
    const results = ["n + @i", "n + @( i + 1 )", "@i + n + @i", "abs( n ) + @struc-a - 1", "n * @i ELSE m - @i",
      "n + INT4`5`", "g && @c ELSE 'x'"];
    for (const column of [...conditions.map(condition), ...results.map(result), "CASE n WHEN 1 THEN n + @i END",
      "SUM( " + condition("n > m + abs( n )") + " )", "abs( " + condition("n > abs( m ) + 1") + " )"]) {
      it(column, () => {
        expect(issues(select(column))).to.deep.equal([]);
        expect(nodes(column, Expressions.SQLFieldList).length).to.equal(1);
      });
    }

    const c = condition("n > m + abs( n )") + " = 1";
    const statements = [
      "SELECT f FROM ztab WHERE " + c + " INTO TABLE @DATA(v).",
      "SELECT f FROM ztab GROUP BY f HAVING SUM( " + condition("n > m + @i") + " ) > 1 INTO TABLE @DATA(v).",
      "SELECT a~f FROM ztab AS a INNER JOIN ztab AS b ON " + condition("a~n > a~m + abs( a~n )") + " = 1 INTO TABLE @DATA(v).",
      "SELECT f FROM ztab ORDER BY " + condition("n > m + abs( n )") + " INTO TABLE @DATA(v).",
      "SELECT f FROM ztab UNION SELECT CASE WHEN n > m THEN f END AS f FROM ztab INTO TABLE @DATA(v).",
      "WITH +c AS ( SELECT n, m FROM ztab ) SELECT " + condition("n > m + abs( n )") + " AS p FROM +c INTO TABLE @DATA(v).",
      "SELECT " + condition("n > m + 1") + " AS p FROM ztab INTO @DATA(v).\nENDSELECT.",
      "DELETE FROM ztab WHERE " + c + ".",
      "UPDATE ztab SET n = 1 WHERE " + c + ".",
      "SELECT f FROM ztab WHERE n > INT4`5` INTO TABLE @DATA(v).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const conditions = ["n > m * - 1", "n > m + - @i", "n > m + + 1", "n > m +", "n > abs( m ) +", "n > abs( m ) 1", "n > abs( m ) -1",
      "n > abs( m ) +1", "n > m + abs( n ) -1", "n > m -1", "n > @i -1", "n > m +n", "n > m -@i", "n > @i + ( m", "n > m + <fs>",
      "f = upper( g ) && 'x'", "f = g && upper( f )", "f = g && CASE WHEN m > 1 THEN 'a' END", "f = g && 'x' + 1",
      "f LIKE g && 'x'", "f LIKE upper( g )", "n IN ( m + 1, 5 )", "n IN ( @i + 1, 5 )", "n BETWEEN m + 1", "n BETWEEN m AND 5 +",
      "n BETWEEN ( m AND 5 )", "n > m + ( SELECT MAX( n ) FROM ztab )", "n = ( SELECT MAX( n ) FROM ztab ) + 1"];
    const results = ["n -@i", "n +@i", "n + - @i", "n + <fs>", "n +"];
    const statements = [...[...conditions.map(condition), ...results.map(result)].map(select),
      "SELECT f FROM ztab WHERE n > abs( m ) + 1 INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE n > ztab~m + abs( n ) INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE n > ztab~m + @i INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE n BETWEEN ztab~m + 1 AND 5 INTO TABLE @DATA(v).",
      "SELECT f FROM ztab GROUP BY f HAVING SUM( n ) > SUM( m ) + 1 INTO TABLE @DATA(v).",
      "SELECT a~f FROM ztab AS a INNER JOIN ztab AS b ON a~n > b~n + abs( b~m ) INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE " + condition("n > abs( m ) + 1") + " > abs( m ) + 1 INTO TABLE @DATA(v).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });

  it("the nodes of a condition", () => {
    const compare = (text: string) => nodes(condition(text), Expressions.SQLCompare).slice(1);
    expect(compare("n > m + 1")).to.deep.equal(["SQLCompareOperator >", "SQLSource m", "+", "Integer 1"]);
    expect(compare("n > @i + m * 2")).to.deep.equal(["SQLCompareOperator >", "SQLSource @i", "+", "SQLFieldName m", "*", "Integer 2"]);
    expect(compare("n > m + abs( n )")).to.deep.equal(["SQLCompareOperator >", "SQLSource m", "+", "SQLFunction abs( n )"]);
    expect(compare("n > abs( m ) + @i")).to.deep.equal(["SQLCompareOperator >", "SQLFunction abs( m )", "+", "@", "SimpleSource3 i"]);
    expect(compare("n BETWEEN m + 1 AND 5")).to.deep.equal(["BETWEEN", "SQLSource m", "+", "Integer 1", "AND", "SQLSource 5"]);
  });

  it("nesting, the time is not exponential", () => {
    const nest = (start: string, inner: string, end: string) => start.repeat(10) + inner + end.repeat(10);
    for (const [start, end] of [["CASE WHEN n > ", " THEN 1 END"], ["CASE WHEN n > m + ", " THEN 1 END"],
      ["CASE WHEN n > m + ( ", " ) THEN 1 END"], ["CASE WHEN n BETWEEN ", " + 1 AND 5 THEN 1 END"],
      ["CASE WHEN n > 1 THEN n + ", " END"]]) {
      expect(issues(select(nest(start, "n", end)))).to.deep.equal([]);
      expect(issues(select(nest(start, "n +", end))).length).to.equal(1);
    }
  }).timeout(10000);

  describe("host variables", () => {
    const columns = [...["n > @nope + abs( m )", "n > m + @nope", "n > abs( m ) + @nope", "n > m + ( @nope + 1 )", "n > m + @( nope + 1 )",
      "n BETWEEN m + @nope AND 5", "n BETWEEN 1 AND m + @nope", "f = g && @nope"].map(condition),
    ...["n + @nope", "n + @( nope + 1 )", "1 ELSE n + @nope"].map(result)];
    for (const column of columns) {
      it(column, () => {
        const found = issues(select(column));
        expect(found.length).to.equal(1);
        expect(found[0]).to.match(/^check_syntax: .*"?nope"? not found/);
      });
    }
  });

  describe("a name without a prefix is a column in CASE, and a host variable elsewhere", () => {
    const statements = [select(condition("n > nope")), select(condition("n > i")), select(condition("n > i + 1")),
      select(condition("f LIKE g")),
      "DELETE FROM ztab WHERE " + condition("n > nope") + " = 1.",
      "UPDATE ztab SET n = 1 WHERE " + condition("n > nope") + " = 1.",
      "SELECT f FROM ztab WHERE n > m INTO TABLE @DATA(v)."];
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.be.greaterThan(0);
        expect(found.every(f => /not found|must be escaped/.test(f))).to.equal(true);
      });
    }

    it("the column of a source that is not known", () => {
      const statement = "SELECT CASE WHEN a~n > x THEN 1 END AS p FROM ztab AS a INNER JOIN zvoid AS b ON b~n = a~n INTO TABLE @DATA(v).";
      expect(issues(statement).filter(i => i.includes("zvoid") === false)).to.deep.equal([]);
    });
  });

  describe("types", () => {
    const types: {column: string, type: string}[] = [
      {column: "CASE WHEN n > abs( m ) + 1 THEN 1 ELSE n + @i END", type: "i"},
      {column: "CASE WHEN n > m + @i THEN b ELSE n + @i END", type: "int8"},
      {column: "CASE WHEN n > m + abs( n ) THEN d END", type: "p LENGTH 6 DECIMALS 2"},
      {column: "CASE WHEN f = g && 'x' THEN f && @c ELSE 'a' END", type: "c LENGTH 20"},
    ];
    for (const {column, type} of types) {
      it(column, () => {
        expect(typeOf(column)?.toABAP()).to.equal(type);
      });
    }
  });
});
