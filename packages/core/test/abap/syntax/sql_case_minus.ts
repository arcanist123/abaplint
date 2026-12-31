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
   ${field("N", "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>")}
   ${field("M", "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>")}
   ${field("T", "<INTTYPE>X</INTTYPE><INTLEN>000001</INTLEN><DATATYPE>INT1</DATATYPE><LENG>000003</LENG>")}
   ${field("B", "<INTTYPE>8</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>INT8</DATATYPE><LENG>000019</LENG>")}
   ${field("D", "<INTTYPE>P</INTTYPE><INTLEN>000006</INTLEN><DATATYPE>DEC</DATATYPE><LENG>000010</LENG><DECIMALS>000002</DECIMALS>")}
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

const filename = "zfoobar.prog.abap";
const data = `DATA i TYPE i.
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

describe("ABAP SQL, a minus in CASE", () => {

  describe("possible", () => {
    const conditions = ["n > - m", "n = - m", "n <> - 1", "n > -1", "n > -m", "n >= - ( m + 1 )", "n > - n + 1", "n > - ( m + 1 ) * 2",
      "n > - abs( m )", "n > - CAST( m AS INT8 )", "n > - @i", "n > - @( i + 1 )", "n > - ( @i + 1 )", "n > - @struc-a", "n > - ztab~m",
      "n BETWEEN - 1 AND 5", "n BETWEEN - n AND - m", "n NOT BETWEEN - ( m + 1 ) AND - 1", "n BETWEEN ( - m ) AND ( m + 1 ) * 2",
      "( n > - m )", "NOT n > - m", "n > - m AND ( n < - 1 OR NOT m = - @i )", "n > ( - m )", "n > ( m )", "n > ( ( m + 1 ) * 2 )",
      "n > ( - m + 1 ) * 2", "n > - CASE m WHEN - 1 THEN 1 ELSE - 2 END", "n > ( CASE WHEN m > - 1 THEN 1 ELSE 2 END )"];
    const columns = [...conditions.map(c => "CASE WHEN " + c + " THEN 1 ELSE 2 END"),
      "CASE - n WHEN - 1 THEN 1 END", "CASE n WHEN - 1 THEN 1 ELSE - ( m + 1 ) END", "CASE n WHEN - m + 1 THEN ( m + 1 ) END",
      "CASE - ( n + 1 ) WHEN - ( m + 1 ) THEN - abs( n ) ELSE - ( - n ) END", "CASE n WHEN - @i THEN - @i END",
      "CASE ( - n ) WHEN ( - 1 ) THEN 1 END", "CASE n WHEN - abs( m ) THEN - @( i + 1 ) END",
      "CASE WHEN n > 1 THEN - n * 2 ELSE - n + 1 END", "CASE WHEN n > 1 THEN - ( n + 1 ) * 2 ELSE - ( m + 1 ) * ( n + 1 ) END",
      "CASE WHEN n > 1 THEN ( - n + 1 ) ELSE ( - ( n + 1 ) ) END",
      "CASE WHEN n > 1 THEN CASE WHEN m > - 1 THEN 1 ELSE - ( n ) END END",
      "CASE WHEN n > 1 THEN ( CASE WHEN m > - 1 THEN 1 ELSE 2 END + 1 ) END",
      "abs( CASE WHEN n > - m THEN 1 END )", "SUM( CASE WHEN n > - m THEN 1 END )",
      "CASE WHEN SUM( n ) > - SUM( m ) THEN 1 ELSE - ( SUM( n ) + 1 ) END"];
    for (const column of columns) {
      it(column, () => {
        expect(issues(select(column))).to.deep.equal([]);
        expect(nodes(column, Expressions.SQLFieldList).length).to.equal(1);
      });
    }

    const statements = [
      "SELECT f FROM ztab WHERE CASE WHEN n > - m THEN 1 ELSE 2 END = 1 INTO TABLE @DATA(v).",
      "SELECT f FROM ztab GROUP BY f HAVING SUM( CASE WHEN n > - m THEN 1 END ) > 1 INTO TABLE @DATA(v).",
      "SELECT a~f FROM ztab AS a INNER JOIN ztab AS b ON CASE WHEN a~n > - a~m THEN 1 END = 1 INTO TABLE @DATA(v).",
      "SELECT f FROM ztab ORDER BY CASE WHEN n > - m THEN 1 ELSE - ( m + 1 ) END INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE f IN ( SELECT f FROM ztab WHERE CASE WHEN n > - m THEN 1 END = 1 ) INTO TABLE @DATA(v).",
      "SELECT f, CASE n WHEN - 1 THEN - n END AS p FROM ztab INTO @DATA(v).\nENDSELECT.",
      "SELECT CASE WHEN n > - m THEN 1 ELSE - ( m + 1 ) END AS p FROM ztab INTO @DATA(v).\nENDSELECT.",
      "DELETE FROM ztab WHERE CASE WHEN n > - m THEN 1 END = 1.",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const conditions = ["n > - - m", "n > ( - - m )", "n >-m", "n > -@i", "n > -( m + 1 )", "n > + m", "n > 1 + - m", "f LIKE - 'A'",
      "n IN ( - 1, 5 )", "n > -", "n BETWEEN - 1 AND"];
    const statements = [...conditions.map(c => select("CASE WHEN " + c + " THEN 1 END")),
      select("CASE n WHEN - - 1 THEN 1 END"),
      select("CASE WHEN n > 1 THEN - - n END"),
      select("CASE WHEN n > 1 THEN n * - 1 END"),
      select("CASE WHEN n > 1 THEN n + ( m END"),
      "SELECT f FROM ztab WHERE n > - m INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE n > - 1 INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE n BETWEEN - 1 AND 5 INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE ( n > - m ) INTO TABLE @DATA(v).",
      "SELECT f FROM ztab GROUP BY f HAVING SUM( n ) > - 1 INTO TABLE @DATA(v).",
      "SELECT a~f FROM ztab AS a INNER JOIN ztab AS b ON a~n > - 1 INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE f IN ( SELECT f FROM ztab WHERE n > - m ) INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE CASE WHEN n > - m THEN 1 END > - 1 INTO TABLE @DATA(v).",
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
    expect(nodes("CASE WHEN n > m + 1 THEN 1 END", Expressions.SQLCompare)).to.deep.equal(
      ["SQLFieldName n", "SQLCompareOperator >", "SQLSource m", "+", "Integer 1"]);
    expect(nodes("CASE WHEN n > -5 THEN 1 END", Expressions.SQLCompare)).to.deep.equal(
      ["SQLFieldName n", "SQLCompareOperator >", "SQLSource -5"]);
    expect(nodes("CASE WHEN n > - m + 1 THEN 1 END", Expressions.SQLCompare)).to.deep.equal(
      ["SQLFieldName n", "SQLCompareOperator >", "-", "SQLFieldName m", "+", "Constant 1"]);
    expect(nodes("CASE WHEN n BETWEEN - 1 AND 5 THEN 1 END", Expressions.SQLCompare)).to.deep.equal(
      ["SQLFieldName n", "BETWEEN", "-", "Constant 1", "AND", "SQLSource 5"]);
  });

  it("the nodes of a result", () => {
    expect(nodes("CASE WHEN n > 1 THEN ( @i ) ELSE - @i END", Expressions.SQLCase)).to.deep.equal(
      ["CASE", "WHEN", "SQLCond n > 1", "THEN", "(", "SQLSource @i", ")", "ELSE", "-", "SQLSource @i", "END"]);
  });

  it("nesting, the time is not exponential", () => {
    const nest = (start: string, inner: string, end: string) => start.repeat(10) + inner + end.repeat(10);
    for (const [start, end] of [["CASE WHEN n > - 1 THEN ", " END"], ["CASE WHEN n > - 1 THEN ( ", " ) END"],
      ["CASE WHEN n > - 1 THEN 1 ELSE - ( ", " ) END"], ["CASE WHEN n > ( ", " ) THEN 1 END"], ["CASE WHEN n > - ", " THEN 1 END"]]) {
      expect(issues(select(nest(start, "n", end)))).to.deep.equal([]);
      expect(issues(select(nest(start, "n +", end))).length).to.equal(1);
    }
  }).timeout(10000);

  describe("host variables", () => {
    const columns = ["CASE WHEN n > - @nope THEN 1 END", "CASE WHEN n > ( @nope + 1 ) THEN 1 END", "CASE WHEN n BETWEEN - @nope AND 5 THEN 1 END",
      "CASE WHEN n > - @( nope + 1 ) THEN 1 END",
      "CASE WHEN n > - ( 2 * ( @nope + 1 ) ) THEN 1 END", "CASE n WHEN - @nope THEN 1 END", "CASE - @nope WHEN 1 THEN 1 END",
      "CASE WHEN n > 1 THEN - @nope END", "CASE WHEN n > 1 THEN 1 ELSE - ( @nope + 1 ) END"];
    for (const column of columns) {
      it(column, () => {
        const found = issues(select(column));
        expect(found.length).to.equal(1);
        expect(found[0]).to.match(/^check_syntax: .*"?nope"? not found/);
      });
    }
  });

  describe("types", () => {
    const types: {column: string, type: string}[] = [
      {column: "CASE WHEN n > - 1 THEN 1 ELSE - ( m + 1 ) END", type: "i"},
      {column: "CASE WHEN n > - 1 THEN 1 ELSE - ( b + 1 ) END", type: "int8"},
      {column: "CASE WHEN n > - 1 THEN - n * 2 ELSE - n + 1 END", type: "i"},
      {column: "CASE - n WHEN - 1 THEN ( - n + 1 ) END", type: "i"},
      {column: "CASE WHEN n > - 1 THEN d ELSE - ( d ) END", type: "p LENGTH 6 DECIMALS 2"},
      {column: "CASE WHEN n > - m THEN 'a' ELSE f END", type: "c LENGTH 10"},
    ];
    for (const {column, type} of types) {
      it(column, () => {
        expect(typeOf(column)?.toABAP()).to.equal(type);
      });
    }
  });
});
