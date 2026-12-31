import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ABAPFile} from "../../../src/abap/abap_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {StructureType, TableType, VoidType} from "../../../src/abap/types/basic";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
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

/** the elements of the SELECT list, each with its nodes */
function list(statement: string): string[][] {
  const file = (buildRegistry(statement).getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0] as ABAPFile;
  const select = file.getStatements().find(s => s.get() instanceof Statements.Select || s.get() instanceof Statements.SelectLoop);
  return (select?.findAllExpressions(Expressions.SQLField) || []).map(f =>
    f.getChildren().map(c => (c instanceof ExpressionNode ? c.get().constructor.name + " " : "") + c.concatTokens()));
}

describe("ABAP SQL, a minus in front of parentheses in the SELECT list", () => {

  describe("possible", () => {
    const columns = ["- ( n )", "- ( n + 1 )", "- ( n + 1 ) * 2", "( - ( n + 1 ) )", "2 * ( - ( n + 1 ) )", "- ( - n )", "- ( - ( n + 1 ) )",
      "- ( - ( - ( n + 1 ) * 2 ) - 3 )", "- ( ( n + 1 ) * 2 ) + ( - ( n ) )", "- ( ( ( n ) ) )", "- ( SUM( n ) + 1 )", "- ( @i + n )",
      "- ( @( i ) + n )", "- ( @i )", "- @( i ) - ( - @( i ) )", "- ( @struc-a + 1 )", "- ( ztab~n - 1 )", "- ( d + 1 )",
      "- ( abs( n ) - CAST( m AS INT4 ) )", "- ( CASE WHEN n > 1 THEN 1 ELSE 2 END )", "- ( SUM( n ) OVER( PARTITION BY m ) + 1 )",
      "- abs( n )", "- SUM( n )", "- n", "-n", "( - n + 1 )", "( - -1 )",
      "n - ( m + 1 )", "n * ( m + 1 ) - ( 2 * ( m - 1 ) )", "( ( n + 1 ) * 2 )", "( n + 1 ) - ( - m )", "( ( f ) )", "( f && ( 'xy' && 'z' ) )",
      "@i - ( n )"];
    for (const column of columns) {
      it(column, () => {
        const statement = select(column);
        expect(issues(statement)).to.deep.equal([]);
        expect(list(statement).length).to.equal(1);
        expect(issues("SELECT f, " + column + " AS p, " + column + " AS q FROM ztab INTO TABLE @DATA(v).")).to.deep.equal([]);
      });
    }

    const statements = [
      "SELECT - ( n + 1 ) FROM ztab INTO TABLE @DATA(v).",
      "SELECT SINGLE - ( n + 1 ) FROM ztab INTO @i.",
      "SELECT DISTINCT - ( n + 1 ) AS p FROM ztab INTO TABLE @DATA(v).",
      "SELECT FROM ztab FIELDS f, - ( n + 1 ) AS p INTO TABLE @DATA(v).",
      "SELECT - ( n + 1 ) AS p FROM ztab INTO @DATA(v).\nENDSELECT.",
      "SELECT f, - ( n + 1 ) AS p FROM ztab INTO @DATA(v).\nENDSELECT.",
      "SELECT f, n - ( n + 1 ) AS p, - ( n * ( m + 1 ) ) AS q FROM ztab INTO @DATA(v).\nENDSELECT.",
      "SELECT - ( n + 1 ) AS p FROM ztab UNION SELECT - ( m * 2 ) AS p FROM ztab INTO TABLE @DATA(v).",
      "SELECT f FROM ztab WHERE n IN ( SELECT - ( m + 1 ) FROM ztab ) INTO TABLE @DATA(v).",
      "WITH +a AS ( SELECT f, - ( n + 1 ) AS p FROM ztab ) SELECT - ( p * 2 ) AS q FROM +a INTO TABLE @DATA(v).",
      "SELECT f FROM ztab ORDER BY f, - ( n + 1 ) DESCENDING INTO TABLE @DATA(v).",
      "SELECT - ( n + 1 ) AS p FROM ztab GROUP BY - ( n + 1 ) INTO TABLE @DATA(v).",
      "SELECT f, - ( SUM( n ) + 1 ) AS p FROM ztab GROUP BY f INTO TABLE @DATA(v).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const columns = ["+ ( n + 1 )", "- - ( n + 1 )", "( - - n )", "( - - ( n + 1 ) )", "n + - ( m )", "n * - ( m + 1 )", "( n + - ( m ) )",
      "-( n + 1 )", "n -( m + 1 )", "- (n + 1 )", "- ( n + 1)", "- ( )", "- ( n + )", "- ( ( n + 1 )"];
    for (const column of columns) {
      it(column, () => {
        const found = issues(select(column));
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });

  it("the operator in front of the parentheses is not the sign of another column", () => {
    const minus = ["SQLFieldName n", "-", "(", "SQLFieldName m", "+", "Constant 1", ")"];
    expect(list("SELECT n - ( m + 1 ) FROM ztab INTO TABLE @DATA(v).")).to.deep.equal([minus]);
    expect(list("SELECT f, n - ( m + 1 ) FROM ztab INTO @DATA(v).\nENDSELECT.")).to.deep.equal([["SQLFieldName f"], minus]);
  });

  it("lists without commas", () => {
    const statement = "TYPES: BEGIN OF ty, f TYPE ztab-f, n TYPE i, m TYPE i, END OF ty.\nDATA tab TYPE TABLE OF ty.\n"
      + "SELECT f n m FROM ztab INTO TABLE tab.";
    expect(issues(statement)).to.deep.equal([]);
    expect(list(statement)).to.deep.equal([["SQLFieldName f"], ["SQLFieldName n"], ["SQLFieldName m"]]);
  });

  it("parentheses inside of parentheses are a node of their own", () => {
    expect(list(select("- ( 2 * ( n + 1 ) )"))).to.deep.equal([
      ["-", "(", "Constant 2", "*", "SQLParenCalculation ( n + 1 )", ")", "AS", "SQLAsName p"]]);
  });

  it("deep nesting, the time is not exponential", () => {
    const deep = "- ( n + ".repeat(40) + "1" + " )".repeat(40);
    expect(issues(select(deep)).length).to.equal(1);
    const valid = "- ( 1 + ( ".repeat(40) + "n + 1" + " ) )".repeat(40);
    expect(issues(select(valid))).to.deep.equal([]);
    expect(issues(select(valid + " )")).length).to.equal(1);
    expect(issues(select(valid.replace("n + 1", "n + "))).length).to.equal(1);
    expect(issues(select("( ".repeat(40) + "n + " + " )".repeat(40))).length).to.equal(1);
  }).timeout(5000);

  it("the host variable behind the minus is checked", () => {
    for (const column of ["- ( @nope + 1 )", "- ( n * ( 2 - @nope ) )", "- ( - ( @( nope ) + 1 ) )"]) {
      expect(issues(select(column))).to.deep.equal(['check_syntax: "nope" not found, findTop']);
    }
  });

  describe("types", () => {
    const types: {column: string, type: string | undefined}[] = [
      {column: "- ( n + 1 )", type: "i"},
      {column: "- ( t )", type: "i"},
      {column: "- ( b + 1 )", type: "int8"},
      {column: "- ( d )", type: "p LENGTH 6 DECIMALS 2"},
      {column: "- ( d + 1 )", type: undefined},
      {column: "n * ( m - ( n + 1 ) )", type: "i"},
      {column: "- ( n - ( b + 1 ) )", type: "int8"},
      {column: "- ( CAST( n AS FLTP ) + 1 )", type: "f"},
      {column: "- ( SUM( n ) + 1 )", type: "i"},
      {column: "( f && ( 'xy' && 'z' ) )", type: "c LENGTH 13"},
    ];
    for (const {column, type} of types) {
      it(column, () => {
        const found = typeOf(column);
        if (type === undefined) {
          expect(found).to.be.instanceof(VoidType);
        } else {
          expect(found?.toABAP()).to.equal(type);
        }
      });
    }
  });
});
