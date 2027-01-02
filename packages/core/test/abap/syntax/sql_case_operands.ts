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
DATA cu TYPE cursor.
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

const cte = "WITH +c AS ( SELECT f, n, m FROM ztab ) WITH ASSOCIATIONS ( JOIN MANY TO ONE ztab AS _s ON _s~f = +c~f )\n  ";
const unknown = /^check_syntax: .*"?nope"? not found/;

describe("ABAP SQL, SQL expressions as the operand of a simple CASE and behind WHEN", () => {

  describe("possible, on both sides", () => {
    const numbers = [
      "n", "n + 1", "n * 2 - m", "5", "1 + 1", "-1", "- 1", "ztab~n", "ztab~n + ztab~m", "n -m", "NULL", "n + NULL",
      "abs( n )", "abs( n ) + 1", "n + abs( m )", "CAST( n AS INT4 )", "div( n, 2 )", "INT4`5`", "INT4`5` + n", "n + INT4`5`",
      "@i", "@i + 1", "n + @i", "@i - n", "- @i", "@( i )", "@struc-a", "@struc-a + 1",
      "- n", "- n + 1", "- ( n + 1 )", "- abs( n )", "( n )", "( n + 1 ) * 2", "( abs( n ) )", "2 * ( ( n + 1 ) * m )",
      "CASE WHEN n = 1 THEN 1 ELSE 2 END", "CASE n WHEN 1 THEN 1 ELSE 2 END + 1", "CASE n + 1 WHEN m + 1 THEN 1 END",
      "SUM( n )", "SUM( n ) + 1", "COUNT( * )", "COUNT( * ) - 1",
    ];
    const texts = [
      "f", "f && 'x'", "'x' && f", "f && g", "( f && 'x' )", "( f && 'x' ) && g", "f && ( g && 'x' )", "'a' & 'b'", "f && 'a' & 'b'",
      "upper( f )", "concat( f, g )", "left( f, 1 )", "coalesce( f, g )", "CAST( n AS CHAR( 11 ) )",
      "@c", "@c && f", "f && @c", "CHAR`x`", "CHAR`x` && f",
    ];
    const columns = [
      ...numbers.flatMap(t => ["CASE " + t + " WHEN 1 THEN 2 ELSE 3 END", "CASE n WHEN " + t + " THEN 2 ELSE 3 END",
        "CASE " + t + " WHEN 1 THEN 2 WHEN " + t + " THEN 3 END"]),
      ...texts.flatMap(t => ["CASE " + t + " WHEN 'A' THEN 2 END", "CASE f WHEN " + t + " THEN 2 END"]),
    ];
    for (const column of columns) {
      it(column, () => {
        expect(issues(select(column))).to.deep.equal([]);
      });
    }
  });

  describe("possible, positions", () => {
    const text = "CASE n + 1 WHEN m + 1 THEN 1 WHEN abs( m ) THEN 2 ELSE 3 + n END";
    const columns = ["SUM( " + text + " )", "abs( " + text + " )", "( " + text + " )", "- " + text, text + " + " + text,
      "CAST( " + text + " AS INT8 )", "CASE WHEN n > " + text + " THEN 1 END", "CASE WHEN " + text + " = 1 THEN 1 END",
      "CASE n WHEN 1 THEN " + text + " + 1 ELSE " + text + " END"];
    const statements = [
      ...columns.map(select),
      "SELECT n FROM ztab WHERE " + text + " = 1 INTO TABLE @DATA(v).",
      "SELECT n FROM ztab WHERE m = ( " + text + " ) INTO TABLE @DATA(v).",
      "SELECT n FROM ztab GROUP BY n HAVING CASE n + 1 WHEN SUM( m ) + 1 THEN 1 END = 1 INTO TABLE @DATA(v).",
      "SELECT a~n FROM ztab AS a INNER JOIN ztab AS b ON CASE a~n + 1 WHEN b~n + 1 THEN 1 END = 1 INTO TABLE @DATA(v).",
      "SELECT CASE n + 1 WHEN 2 THEN 1 END AS p FROM ztab GROUP BY CASE n + 1 WHEN 2 THEN 1 END INTO TABLE @DATA(v).",
      "SELECT n FROM ztab ORDER BY " + text + " INTO TABLE @DATA(v).",
      "SELECT SINGLE " + text + " AS p FROM ztab INTO @DATA(v).",
      "SELECT " + text + " AS p FROM ztab INTO @DATA(v).\nENDSELECT.",
      "OPEN CURSOR @cu FOR SELECT " + text + " AS p FROM ztab.",
      "SELECT n FROM ztab UNION SELECT " + text + " AS n FROM ztab INTO TABLE @DATA(v).",
      "WITH +c AS ( SELECT " + text + " AS p FROM ztab ) SELECT CASE p + 1 WHEN 1 + 1 THEN 1 END AS q FROM +c INTO TABLE @DATA(v).",
      "DELETE FROM ztab WHERE " + text + " = 1.",
      "UPDATE ztab SET g = 'A' WHERE " + text + " = 1.",
      cte + "SELECT CASE \\_s-n + 1 WHEN \\_s-m * 2 THEN 1 END AS p FROM +c AS x INTO TABLE @DATA(v).",
      cte + "SELECT CASE x~\\_s-f && 'x' WHEN 'Ax' THEN 1 END AS p FROM +c AS x INTO TABLE @DATA(v).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const columns = ["CASE - - n WHEN 1 THEN 1 END", "CASE + n WHEN 1 THEN 1 END", "CASE n + - m WHEN 1 THEN 1 END",
      "CASE n = 1 WHEN 1 THEN 1 END", "CASE n WHEN - - m THEN 1 END", "CASE n WHEN + m THEN 1 END",
      "CASE n WHEN m + - 1 THEN 1 END", "CASE n WHEN 1, 2 THEN 1 END",
      "CASE n WHEN 1 OR 2 THEN 1 END", "CASE n + WHEN 1 THEN 1 END", "CASE n WHEN m + THEN 1 END", "CASE n + 1 END",
      // without an operand a condition is needed
      "CASE WHEN n THEN 1 END", "CASE WHEN n + 1 THEN 1 END", "CASE WHEN abs( n ) THEN 1 END",
      "CASE WHEN CASE n WHEN 1 THEN 1 END THEN 1 END"];
    for (const column of columns) {
      it(column, () => {
        const found = issues(select(column));
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });

  describe("an unknown host variable", () => {
    const texts = ["CASE @nope WHEN 1 THEN 1 END", "CASE n + @nope WHEN 1 THEN 1 END", "CASE abs( @nope ) WHEN 1 THEN 1 END",
      "CASE 2 * ( n + @nope ) WHEN 1 THEN 1 END", "CASE 2 * ( n * ( m + @nope ) ) WHEN 1 THEN 1 END", "CASE n WHEN @nope THEN 1 END",
      "CASE n WHEN m + @nope THEN 1 END", "CASE n WHEN 1 THEN 1 WHEN abs( @nope ) + 1 THEN 2 END", "CASE n WHEN 1 THEN @nope END",
      "CASE WHEN n = @nope THEN 1 END", "CASE CASE n WHEN m + @nope THEN 1 END WHEN 1 THEN 1 END"];
    const statements = texts.flatMap(t => [select(t),
      "SELECT n FROM ztab WHERE " + t + " = 1 INTO TABLE @DATA(v).",
      "SELECT n FROM ztab WHERE 1 = ( " + t + " ) INTO TABLE @DATA(v).",
      "SELECT n FROM ztab ORDER BY " + t + " INTO TABLE @DATA(v).",
      "DELETE FROM ztab WHERE " + t + " = 1.",
      "UPDATE ztab SET g = 'A' WHERE " + t + " = 1."]);
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.match(unknown);
      });
    }
  });

  describe("the type is the one of the results", () => {
    const types: {column: string, type: string}[] = [
      {column: "CASE n + 1 WHEN 1 THEN f END", type: "c LENGTH 10"},
      {column: "CASE f && 'x' WHEN 'Ax' THEN 2 ELSE 3 + n END", type: "i"},
      {column: "CASE n WHEN b + 1 THEN 1 END", type: "i"},
      {column: "CASE n WHEN 1 THEN b END", type: "int8"},
      {column: "CASE f WHEN g && 'x' THEN f && @c ELSE 'a' END", type: "c LENGTH 20"},
      {column: "CASE CASE n WHEN 1 THEN 'A' END WHEN upper( f ) THEN n END", type: "i"},
    ];
    for (const {column, type} of types) {
      it(column, () => {
        expect(typeOf(column)?.toABAP()).to.equal(type);
      });
    }
  });

  describe("the nodes", () => {
    const tests: {column: string, expected: string[]}[] = [
      {column: "CASE n WHEN 1 THEN 2 END",
        expected: ["CASE", "SQLFieldName n", "WHEN", "Constant 1", "THEN", "SQLSource 2", "END"]},
      {column: "CASE @i WHEN ( m ) THEN 2 END",
        expected: ["CASE", "@", "SimpleFieldChain2 i", "WHEN", "(", "SQLFieldName m", ")", "THEN", "SQLSource 2", "END"]},
      {column: "CASE WHEN n + 1 > 5 THEN 2 END",
        expected: ["CASE", "WHEN", "SQLCond n + 1 > 5", "THEN", "SQLSource 2", "END"]},
      {column: "CASE n + 1 WHEN m * @i THEN 2 END",
        expected: ["CASE", "SQLFieldName n", "+", "Constant 1", "WHEN", "SQLFieldName m", "*", "@", "SimpleFieldChain2 i",
          "THEN", "SQLSource 2", "END"]},
      {column: "CASE abs( n ) WHEN 2 * ( ( m + 1 ) * 2 ) THEN 2 END",
        expected: ["CASE", "SQLFunction abs( n )", "WHEN", "Constant 2", "*", "(", "SQLParenCalculation ( m + 1 )", "*", "Constant 2", ")",
          "THEN", "SQLSource 2", "END"]},
    ];
    for (const {column, expected} of tests) {
      it(column, () => {
        expect(nodes(column, Expressions.SQLCase)).to.deep.equal(expected);
      });
    }
  });

  describe("nested CASE, the time must not grow exponentially", () => {
    const nestings: {[name: string]: (text: string) => string} = {
      "the operand": t => "CASE " + t + " WHEN 1 THEN 1 END",
      "WHEN": t => "CASE n WHEN " + t + " THEN 1 END",
      "parentheses behind WHEN": t => "CASE n WHEN ( " + t + " + 1 ) THEN 1 END",
      "THEN": t => "CASE n + 1 WHEN m + 1 THEN " + t + " END",
      "ELSE": t => "CASE n + 1 WHEN m + 1 THEN 1 ELSE " + t + " END",
    };
    for (const [name, nest] of Object.entries(nestings)) {
      it(name, () => {
        let text = "n";
        for (let level = 0; level < 10; level++) {
          text = nest(text);
        }
        expect(issues(select(text))).to.deep.equal([]);
      });
    }
  });

});
