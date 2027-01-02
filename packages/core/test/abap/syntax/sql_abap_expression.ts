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
import {Expression} from "../../../src/abap/2_statements/combi";
import {ExpressionNode} from "../../../src/abap/nodes";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";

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
const data = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(val) TYPE i.
    DATA attr TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA i8 TYPE int8.
DATA pk TYPE p LENGTH 8 DECIMALS 2.
DATA c TYPE c LENGTH 10.
DATA ref TYPE REF TO i.
DATA obj TYPE REF TO lcl.
DATA: BEGIN OF struc, a TYPE i, END OF struc.
DATA itab LIKE STANDARD TABLE OF struc WITH EMPTY KEY.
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
  const type = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(10, 1), filename)?.findVariable("v")?.getType();
  return ((type as TableType).getRowType() as StructureType).getComponentByName("p");
}

/** the nodes of the first one of the type, each with its text */
function nodes(column: string, type: new () => Expression): string[] {
  const file = (buildRegistry(select(column)).getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0] as ABAPFile;
  const statement = file.getStatements().find(s => s.get() instanceof Statements.Select);
  return (statement?.findFirstExpression(type)?.getChildren() || []).map(c =>
    (c instanceof ExpressionNode ? c.get().constructor.name + " " : "") + c.concatTokens());
}

/** the number of times the variable is read */
function reads(statement: string, name: string): number {
  const reg = buildRegistry(statement);
  const count = (node: ISpaghettiScopeNode): number => node.getData().references.filter(r =>
    r.referenceType === ReferenceType.DataReadReference && r.resolved?.getName().toUpperCase() === name).length
    + node.getChildren().reduce((sum, c) => sum + count(c), 0);
  return count(new SyntaxLogic(reg, reg.getObject("PROG", "ZFOOBAR") as ABAPObject).run().spaghetti.getTop());
}

const unknown = /^check_syntax: .*"?nope"? not found/;

describe("ABAP SQL, an ABAP expression in @( ) in the SELECT list", () => {

  describe("possible, the expression", () => {
    const expressions = [
      "i", "i + 1", "sy-tabix + 1", "i * 2 - 1", "( i + 1 ) * 2", "- i", "- ( i + 1 )", "i ** 2", "i DIV 2", "pk * 2", "i8 + 1",
      "5", "-5", "'x'", "`x`", "'a' & 'b'", "'x' && c", "c && i", "|x|", "|{ sy-uname }|", "|{ i }a| && c",
      "c(1)", "c+1(1)", "c+1(1) && 'x'", "struc-a + 1", "ref->*", "ref->* + 1", "obj->attr", "obj->attr + 1",
      "lcl=>get( )", "lcl=>get( ) + 1", "NEW lcl( )->get( )", "NEW lcl( )->attr", "itab[ 1 ]-a", "itab[ a = i ]-a + 1",
      "CONV i( c )", "COND i( WHEN i = 1 THEN 2 )", "COND #( WHEN i = 1 THEN 2 )", "SWITCH i( i WHEN 1 THEN 2 )", "VALUE i( )",
      "REDUCE i( INIT sum = 0 FOR row IN itab NEXT sum = sum + row-a )",
      "lines( itab )", "strlen( c )", "abs( i )", "to_upper( c )", "nmax( val1 = i val2 = 1 )", "xsdbool( i = 1 )",
    ];
    for (const expression of expressions) {
      it(expression, () => {
        expect(issues(select("@( " + expression + " )"))).to.deep.equal([]);
      });
    }
  });

  describe("possible, as an operand", () => {
    const columns = [
      "n * ( n + 1 )", "f && ( f && 'x' )",
      "@( i + 1 ) + n", "@( i + 1 ) -n", "n + @( i + 1 )", "n * @( i + 1 ) + m", "- @( i + 1 )", "( @( i + 1 ) )", "( ( @( i + 1 ) ) )",
      "( n + @( i + 1 ) ) * 2", "( @( i + 1 ) * n )", "@( i + 1 ) * @( i + 2 )", "@( 'x' ) && f", "f && @( c+1(1) )",
      "abs( @( i + 1 ) )", "abs( n + @( i + 1 ) )", "SUM( @( i + 1 ) )", "SUM( n ) + @( i + 1 )", "coalesce( n, @( i + 1 ) )",
      "CASE @( i + 1 ) WHEN 1 THEN 2 END", "CASE n WHEN @( i + 1 ) THEN 2 WHEN m + @( i + 1 ) THEN 3 END",
      "CASE n WHEN 1 THEN ( n + @( i + 1 ) ) ELSE @( i + 1 ) END", "CASE WHEN n = ( @( i + 1 ) ) THEN 2 END",
    ];
    for (const column of columns) {
      it(column, () => {
        expect(issues(select(column))).to.deep.equal([]);
      });
    }
  });

  describe("possible, positions", () => {
    const statements = [
      "SELECT @( i + 1 ) FROM ztab INTO TABLE @DATA(v).",
      "SELECT n, @( i + 1 ) AS p FROM ztab INTO TABLE @DATA(v).",
      "SELECT @( i + 1 ) AS p,n FROM ztab INTO TABLE @DATA(v).",
      "SELECT DISTINCT @( i + 1 ) AS p, n FROM ztab INTO TABLE @DATA(v).",
      "SELECT FROM ztab FIELDS @( i + 1 ) AS p INTO TABLE @DATA(v).",
      "SELECT SINGLE @( |x| ) AS p FROM ztab INTO @DATA(v).",
      "SELECT @( i + 1 ) AS p FROM ztab INTO @DATA(v).\nENDSELECT.",
      "SELECT @( i + 1 ) FROM ztab INTO @DATA(v).\nENDSELECT.",
      "SELECT n, @( i + 1 ) AS p FROM ztab INTO (@DATA(v), @DATA(w)).\nENDSELECT.",
      "SELECT @( |x| ) AS p, @( i * 2 ) AS q FROM ztab INTO @DATA(v).\nENDSELECT.",
      "SELECT FROM ztab FIELDS @( i + 1 ) + n AS p INTO @DATA(v).\nENDSELECT.",
      "SELECT n, @( i + 1 ) AS p FROM ztab GROUP BY n INTO TABLE @DATA(v).",
      "SELECT n FROM ztab ORDER BY n + @( i + 1 ) INTO TABLE @DATA(v).",
      "SELECT @( i + 1 ) AS n FROM ztab UNION SELECT n FROM ztab INTO TABLE @DATA(v).",
      "SELECT n FROM ztab UNION ALL SELECT @( i + 1 ) AS n FROM ztab INTO TABLE @DATA(v).",
      "WITH +c AS ( SELECT @( i + 1 ) AS p FROM ztab ) SELECT p, @( |x| ) AS q FROM +c INTO TABLE @DATA(v).",
      "SELECT n FROM ztab WHERE n IN ( SELECT @( i + 1 ) AS p FROM ztab ) INTO TABLE @DATA(v).",
      "SELECT n FROM ztab WHERE EXISTS ( SELECT @( i + 1 ) AS p FROM ztab ) INTO TABLE @DATA(v).",
      "SELECT n FROM ztab WHERE n = ( @( i + 1 ) ) INTO TABLE @DATA(v).",
      "SELECT @( i + 1 ) AS p, a FROM @itab AS x INTO TABLE @DATA(v).",
      "INSERT ztab FROM ( SELECT @( CONV char10( c ) ) AS f, g, n, m, t, b, d FROM ztab ).",
      "DELETE FROM ztab WHERE ( n + @( i + 1 ) ) = 5.",
      "DELETE FROM ztab WHERE CASE n WHEN @( i + 1 ) THEN 1 END = 1.",
      "UPDATE ztab SET g = 'A' WHERE n = ( m * @( i + 1 ) ).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const columns = ["@(i + 1)", "@( i + 1)", "@(i + 1 )", "@ ( i + 1 )", "@(|x|)", "@( i + 1 )+ n", "n -@( i + 1 )", "-@( i + 1 )",
      "(@( i + 1 ) )", "@( i + 1 )-a", "@( @i + 1 )", "@( i +1 )", "@( i = 1 )", "@( i, i )", "@( )", "@( i i )"];
    for (const column of columns) {
      it(column, () => {
        const found = issues(select(column));
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });

  describe("an unknown name is reported once", () => {
    const statements = [
      ...["@( nope + 1 )", "@( i + nope )", "@( |{ nope }| )", "n + @( nope + 1 )", "( n + @( nope + 1 ) ) * 2", "abs( @( nope + 1 ) )",
        "CASE @( nope + 1 ) WHEN 1 THEN 1 END", "CASE n WHEN @( nope + 1 ) THEN 1 END", "CASE n WHEN 1 THEN ( n + @( nope + 1 ) ) END",
        "CASE WHEN n = ( @( nope + 1 ) ) THEN 1 END"].map(select),
      "SELECT n, @( nope + 1 ) AS p FROM ztab INTO @DATA(v).\nENDSELECT.",
      "SELECT n FROM ztab UNION SELECT @( nope + 1 ) AS n FROM ztab INTO TABLE @DATA(v).",
      "WITH +c AS ( SELECT @( nope + 1 ) AS p FROM ztab ) SELECT p FROM +c INTO TABLE @DATA(v).",
      "SELECT n FROM ztab WHERE n IN ( SELECT @( nope + 1 ) AS p FROM ztab ) INTO TABLE @DATA(v).",
      "SELECT n FROM ztab WHERE ( n + @( nope + 1 ) ) = 1 INTO TABLE @DATA(v).",
      "SELECT n FROM ztab WHERE CASE n WHEN @( nope + 1 ) THEN 1 END = 1 INTO TABLE @DATA(v).",
      "SELECT n FROM ztab ORDER BY CASE n WHEN @( nope + 1 ) THEN 1 END INTO TABLE @DATA(v).",
      "DELETE FROM ztab WHERE ( n + @( nope + 1 ) ) = 1.",
      "DELETE FROM ztab WHERE CASE n WHEN @( nope + 1 ) THEN 1 END = 1.",
      "UPDATE ztab SET g = 'A' WHERE CASE @( nope + 1 ) WHEN 1 THEN 1 END = 1.",
    ];
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.match(unknown);
      });
    }

    it("a column is not known in the expression", () => {
      const found = issues(select("@( n + 1 )"));
      expect(found.length).to.equal(1);
      expect(found[0]).to.match(/^check_syntax: "n" not found/);
    });
  });

  describe("the variable is read once", () => {
    for (const column of ["@( i )", "@( i + 1 )", "n + @( i + 1 )", "( n + @( i + 1 ) ) * 2", "CASE @( i + 1 ) WHEN 1 THEN 1 END",
      "CASE n WHEN 1 THEN ( n + @( i + 1 ) ) END"]) {
      it(column, () => {
        expect(reads(select(column), "I")).to.equal(1);
      });
    }
  });

  describe("the type", () => {
    const types: {column: string, type: string}[] = [
      ...["i + 1", "( i + 1 ) * 2", "- i", "+ i", "i / 2", "i DIV 2", "i MOD 2", "sy-tabix + 1", "struc-a * i", "itab[ 1 ]-a + 1", "5", "-5"]
        .map(t => ({column: "@( " + t + " )", type: "i"})),
      ...["|x|", "|{ i }a|", "c && 'x'", "'x' && 'y'", "c && i", "c && c && i", "`x`"]
        .map(t => ({column: "@( " + t + " )", type: "string"})),
      {column: "@( 'abc' )", type: "c LENGTH 3"},
      {column: "@( 'ab ' )", type: "c LENGTH 3"},
      {column: "@( 'a' & 'b' )", type: "c LENGTH 2"},
      {column: "@( i + 1 ) + n", type: "i"},
      {column: "@( i + 1 ) + b", type: "int8"},
      {column: "coalesce( n, @( i + 1 ) )", type: "i"},
      {column: "CASE n WHEN 1 THEN @( i + 1 ) END", type: "i"},
      {column: "f && @( 'x' )", type: "c LENGTH 11"},
    ];
    for (const {column, type} of types) {
      it(column, () => {
        expect(typeOf(column)?.toABAP()).to.equal(type);
      });
    }

    // the result of the calculation is not of type i, or it is not known here
    for (const expression of ["i ** 2", "i + i8", "i8 + 1", "pk + 1", "- pk", "i + '1'", "c + 1", "CONV i( c ) + 1", "lcl=>get( )"]) {
      it(expression + ", not known", () => {
        expect(typeOf("@( " + expression + " )")).to.be.instanceof(VoidType);
      });
    }
  });

  describe("the nodes", () => {
    const tests: {column: string, expected: string[]}[] = [
      {column: "@( i )", expected: ["@", "(", "SimpleFieldChain2 i", ")"]},
      {column: "@( struc-a ) + n", expected: ["@", "(", "SimpleFieldChain2 struc-a", ")", "+", "SQLFieldName n"]},
      {column: "@( i + 1 )", expected: ["@", "(", "Source i + 1", ")"]},
      {column: "n * @( |x| )", expected: ["SQLFieldName n", "*", "@", "(", "Source |x|", ")"]},
      {column: "@( 5 )", expected: ["@", "(", "Source 5", ")"]},
    ];
    for (const {column, expected} of tests) {
      it(column, () => {
        expect(nodes(column, Expressions.SQLField)).to.deep.equal([...expected, "AS", "SQLAsName p"]);
      });
    }
  });

  describe("nested parentheses, the time must not grow exponentially", () => {
    const nestings: {[name: string]: (text: string) => string} = {
      "in the expression": t => "@( " + t + " )",
      "around it": t => t.replace("i + 1", "@( i + 1 )"),
    };
    for (const [name, nest] of Object.entries(nestings)) {
      it(name, () => {
        expect(issues(select(nest("( ".repeat(20) + "i + 1" + " )".repeat(20))))).to.deep.equal([]);
      });
    }
  });

});
