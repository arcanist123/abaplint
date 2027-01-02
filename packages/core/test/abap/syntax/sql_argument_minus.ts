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
  const config = {...json, syntax: {...syntax, version: "v816"}, rules: {parser_error: true, check_syntax: true}};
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

/** the nodes of the last argument */
function argument(column: string): string[] {
  const file = (buildRegistry(select(column)).getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0] as ABAPFile;
  const statements = file.getStatements();
  const inputs = statements[statements.length - 1].findAllExpressions(Expressions.SQLFunctionInput);
  return inputs[inputs.length - 1].getChildren().map(c => (c instanceof ExpressionNode ? c.get().constructor.name + " " : "") + c.concatTokens());
}

describe("ABAP SQL, a minus in front of an argument of a function or an aggregate", () => {

  describe("possible", () => {
    const operands = ["- m", "-m", "- m + 1", "- m - m", "-m * -1", "( - m + 1 )", "( -m )", "- ( m + 1 )", "- ( - m )", "m * ( - m )",
      "m - ( -m )", "- 1", "- -1", "-1", "- 5 + m", "m - -1", "- ztab~m", "-ztab~m", "- abs( m )", "-abs( - m )", "- NULL",
      "- @i", "- @( i )", "- @( i + 1 )", "- @struc-a", "- @ref->*", "- @i - 1", "- @i + m", "- @sy-tabix",
      "- CAST( - m AS INT8 )", "- CASE WHEN n = 1 THEN 2 ELSE 3 END", "-CASE WHEN abs( - n ) = 1 THEN 2 ELSE 3 END"];
    for (const operand of operands) {
      it(operand, () => {
        expect(issues(select(`coalesce( n, ${operand} )`))).to.deep.equal([]);
        expect(issues(select(`coalesce( ${operand}, n )`))).to.deep.equal([]);
      });
    }

    const columns = ["MAX( - n )", "MIN( -n )", "SUM( - n )", "SUM( DISTINCT -n )", "AVG( - n )", "AVG( - n AS D34N )",
      "AVG( - n AS DEC( 10,2 ) )", "COUNT( - n )", "COUNT( DISTINCT - n )", "MEDIAN( - n )", "CORR( - n, -m )",
      "SUM( - n ) OVER( )", "MAX( n ) OVER( PARTITION BY - m, -n ORDER BY f )", "LEAD( - n, 1, - m ) OVER( ORDER BY f )",
      "FIRST_VALUE( - n ) OVER( ORDER BY f )", "CAST( - n AS INT8 )", "mod( -n, 3 )", "div( n, - 3 )", "round( d, - 2 )",
      "round( - d, - @i )", "ceil( - d )", "division( - n, - m, 2 )", "greatest( - n, - m )", "dats_add_days( @sy-datum, - 5 )",
      "tstmp_add_seconds( tstmp = @i, seconds = - @i )"];
    for (const column of columns) {
      it(column, () => {
        expect(issues(select(column))).to.deep.equal([]);
      });
    }

    const statements = [
      `SELECT f FROM ztab WHERE abs( - n ) = 1 AND n > coalesce( m, - 1 ) INTO TABLE @DATA(v).`,
      `SELECT f FROM ztab GROUP BY f HAVING SUM( - n ) < SUM( -m ) INTO TABLE @DATA(v).`,
      `SELECT a~f FROM ztab AS a INNER JOIN ztab AS b ON a~n = abs( - b~n ) INTO TABLE @DATA(v).`,
      `SELECT f, n FROM ztab ORDER BY abs( - n ) DESCENDING INTO TABLE @DATA(v).`,
      `SELECT abs( - n ) AS p FROM ztab GROUP BY abs( - n ) INTO TABLE @DATA(v).`,
      `SELECT f FROM ztab WHERE n IN ( SELECT coalesce( n, - m ) FROM ztab ) INTO TABLE @DATA(v).`,
      `WITH +a AS ( SELECT coalesce( n, - @i ) AS p FROM ztab ) SELECT p FROM +a INTO TABLE @DATA(v).`,
      `SELECT MAX( - n ) FROM ztab INTO @DATA(v).`,
      `SELECT coalesce( n, - m ) AS p FROM ztab INTO @DATA(v).\nENDSELECT.`,
      `DELETE FROM ztab WHERE abs( - n ) = 1.`,
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const operands = ["+ m", "- + m", "- - m", "- -m", "m * - m", "m + - 1", "m - - 1", "m * -m", "-( m )", "-@i", "-@( i )",
      "@i + - 1", "-"];
    for (const operand of operands) {
      it(operand, () => {
        const found = issues(select(`coalesce( n, ${operand} )`));
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });

  it("a number with a sign is a literal, any other minus is a token of its own", () => {
    expect(argument("coalesce( n, -1 )")).to.deep.equal(["Constant -1"]);
    expect(argument("coalesce( n, - 1 )")).to.deep.equal(["-", "Constant 1"]);
    expect(argument("coalesce( n, -m )")).to.deep.equal(["-", "SQLFieldName m"]);
    expect(argument("coalesce( n, - m - 1 )")).to.deep.equal(["-", "SQLFieldName m", "-", "Constant 1"]);
  });

  it("the host variable behind the minus is checked", () => {
    for (const column of ["coalesce( n, - @nope )", "MAX( - @nope )", "CAST( - @( nope ) AS INT4 )", "coalesce( n, - ( @nope + 1 ) )"]) {
      expect(issues(select(column))).to.deep.equal([`check_syntax: "nope" not found, findTop`]);
    }
  });

  describe("types", () => {
    const types: {column: string, type: string | undefined}[] = [
      {column: "coalesce( n, - m )", type: "i"},
      {column: "coalesce( t, - t )", type: "i"},
      {column: "coalesce( - n, b )", type: "int8"},
      {column: "coalesce( d, - d )", type: "p LENGTH 6 DECIMALS 2"},
      {column: "coalesce( d, - n )", type: undefined},
      {column: "coalesce( n, - NULL )", type: undefined},
      {column: "MAX( - t )", type: "i"},
      {column: "SUM( - d )", type: "p LENGTH 6 DECIMALS 2"},
      {column: "AVG( - n )", type: "f"},
      {column: "abs( - b )", type: "int8"},
      {column: "mod( - t, 3 )", type: "i"},
      {column: "left( f, - 1 )", type: undefined},
      {column: "round( d, - 2 )", type: undefined},
      {column: "division( - n, 2, 3 )", type: undefined},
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
