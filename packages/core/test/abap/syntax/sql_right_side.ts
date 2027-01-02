import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ABAPFile} from "../../../src/abap/abap_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {ExpressionNode} from "../../../src/abap/nodes";

function field(name: string, attributes: string): string {
  return `<DD03P><FIELDNAME>${name}</FIELDNAME>${attributes}</DD03P>`;
}

const char = "<INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>";
const int4 = "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>";
const table = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <DD02V><TABNAME>ZTAB</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>TRANSP</TABCLASS></DD02V>
  <DD03P_TABLE>
   ${field("F", "<KEYFLAG>X</KEYFLAG>" + char)}
   ${field("G", char)}
   ${field("N", int4)}
   ${field("M", int4)}
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

const data = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA a TYPE i.
ENDCLASS.
DATA: i TYPE i, v TYPE c LENGTH 3, o TYPE REF TO lcl, dy TYPE string.
DATA: BEGIN OF st, a TYPE i, END OF st.
DATA cu TYPE cursor.
`;
const cte = "WITH +c AS ( SELECT f, g, n, m FROM ztab )\n" +
  "  WITH ASSOCIATIONS ( JOIN MANY TO ONE ztab AS _s ON _s~f = +c~f AND _s~n = ( +c~m + 1 ) )\n  ";

function buildRegistry(statement: string): Registry {
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version: "v816"}, rules: {parser_error: true, structure: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile("zfoobar.prog.abap", data + statement));
  reg.addFile(new MemoryFile("ztab.tabl.xml", table)).parse();
  return reg;
}

function issues(statement: string): string[] {
  return buildRegistry(statement).findIssues().map(i => i.getKey() + ": " + i.getMessage());
}

const where = (text: string) => `SELECT f FROM ztab WHERE ${text} INTO TABLE @DATA(t).`;
const having = (text: string) => `SELECT n FROM ztab GROUP BY n HAVING ${text} INTO TABLE @DATA(t).`;
const join = (text: string) => `SELECT a~f FROM ztab AS a INNER JOIN ztab AS b ON ${text} INTO TABLE @DATA(t).`;
const path = (text: string) => `${cte}SELECT x~f FROM +c AS x WHERE ${text} INTO TABLE @DATA(t).`;

/** the nodes of the first condition, a comparison with its operands */
function nodes(text: string): string {
  const file = (buildRegistry(where(text)).getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0] as ABAPFile;
  const dump = (node: ExpressionNode): string => node.getChildren().map(c => {
    if (!(c instanceof ExpressionNode)) {
      return c.concatTokens();
    }
    const name = c.get().constructor.name;
    return ["SQLCond", "SQLCompare", "SQLParenCalculation"].includes(name) ? `${name}[${dump(c)}]` : name;
  }).join(" ");
  const statements = file.getStatements();
  return dump(statements[statements.length - 1].findFirstExpression(Expressions.SQLCond)!);
}

describe("ABAP SQL, SQL expressions on the right side of a comparison", () => {

  describe("possible", () => {
    const wheres = [
      // operands
      "n = ( m + 1 )", "n = ( m )", "n = ( ztab~m )", "n = ( abs( m ) )", "n = ( abs( m ) + 1 )", "n = ( 5 )", "n = ( -5 )", "n = ( @i )",
      "n = ( @st-a )", "n = ( @o->a )", "n = ( m + @i )", "n = ( @i + m )", "n = ( INT4`5` )", "n = ( m + INT4`5` )", "n = ( 1 + 2 )",
      "n = ( CAST( m AS INT4 ) )", "n = ( CASE WHEN m = 1 THEN 1 ELSE 2 END )", "n = ( CASE WHEN m = 1 THEN 1 ELSE 2 END + 1 )",
      // a sign, the blanks, and parentheses
      "n = ( - m )", "n = ( -m )", "n = ( - ( m + 1 ) )", "n = ( m -n )", "n = ( m * -1 )", "n = ( ( m ) )", "n = ( ( ( m ) ) )",
      "n = ( ( m + 1 ) * 2 )", "n = ( 2 * ( m + 1 ) )", "n = ( ( - m ) )", "n = ( ( @i ) )",
      // character-like
      "f = ( g && 'x' )", "f = ( 'x' && g )", "f = ( g )", "f = ( 'AA' )", "f = ( @v )", "f = ( @v && g )", "f = ( upper( g ) )",
      "f = ( CHAR`x` )", "f = ( g && CHAR`x` )", "f = ( 'a' & 'b' )", "f = ( g && ( f && 'x' ) )", "f = ( ( f && g ) && 'x' )",
      // operators and the left side
      "n <> ( m + 1 )", "n < ( m + 1 )", "n >= ( m + 1 )", "n EQ ( m + 1 )", "n NE ( m )", "n GT ( 5 )", "n LE ( abs( m ) )",
      "n + 1 = ( m + 1 )", "( n + 1 ) * 2 = ( m + 1 )", "( n ) = ( m )",
      // next to other conditions
      "( n = ( m + 1 ) )", "( n = ( m + 1 ) OR m = ( n - 1 ) ) AND NOT n = ( 5 )", "n = ( m + 1 ) AND (dy)",
      "n = ( CASE WHEN m = ( n + 1 ) THEN 1 ELSE 2 END )",
      // functions behind BETWEEN, without parentheses
      "n BETWEEN abs( m ) AND abs( n )", "n BETWEEN 1 AND abs( m ) AND m = 1", "n BETWEEN ztab~m AND abs( m )",
      "n BETWEEN abs( m ) AND @i", "n BETWEEN CAST( m AS INT4 ) AND 5", "f NOT BETWEEN upper( g ) AND 'ZZ'",
      // subqueries and lists
      "n = ( SELECT MAX( n ) FROM ztab WHERE m = ( n + 1 ) )", "n = ANY ( SELECT n FROM ztab )",
      "n IN ( SELECT n FROM ztab WHERE m = ( n ) )", "n IN ( 5 )", "n IN ( 1, 2 )",
    ];
    const havings = ["n = ( SUM( m ) )", "n = ( SUM( m ) + 1 )", "SUM( m ) > ( n + 1 )", "SUM( m ) > ( SUM( n ) * 2 )",
      "COUNT( * ) > ( COUNT( * ) - 1 )", "n = ( abs( SUM( m ) ) )", "n BETWEEN abs( MIN( m ) ) AND 5"];
    const joins = ["a~n = ( b~n + 1 )", "a~n = ( b~n )", "a~n = ( abs( b~n ) )", "a~n = ( @i + b~n )", "a~f = ( b~f && 'x' )",
      "a~n = ( CASE WHEN b~n = 1 THEN 1 ELSE 2 END )", "a~f = ( b~f ) AND a~n > ( b~m * 2 )", "a~n BETWEEN 1 AND abs( b~n )"];
    const paths = ["n = ( \\_s-n )", "n = ( \\_s-n + 1 )", "n = ( x~\\_s-n * 2 )", "n = ( - \\_s-n )", "f = ( \\_s-f && 'x' )",
      "\\_s[ n = ( m + 1 ) ]-n = 1", "n = ( \\_s[ n = ( m + 1 ) ]-n )"];
    const statements = [...wheres.map(where), ...havings.map(having), ...joins.map(join), ...paths.map(path),
      "SELECT f FROM ztab WHERE n = ( m + 1 ) INTO @DATA(t).\nENDSELECT.",
      "SELECT SINGLE f FROM ztab WHERE n = ( m + 1 ) INTO @DATA(t).",
      "UPDATE ztab SET g = 'A' WHERE n = ( m + @i ).",
      "DELETE FROM ztab WHERE f = ( g ) AND n > ( abs( m ) ).",
      "DELETE FROM ztab WHERE n BETWEEN abs( m ) AND 5.",
      "SELECT f FROM ztab AS a WHERE EXISTS ( SELECT f FROM ztab WHERE n = ( m + 1 ) AND f = ( a~f ) ) INTO TABLE @DATA(t).",
      "WITH +c AS ( SELECT n, m FROM ztab WHERE n = ( m + 1 ) ) SELECT n FROM +c WHERE n = ( m * 2 ) INTO TABLE @DATA(t).",
      "OPEN CURSOR @cu FOR SELECT f FROM ztab WHERE n = ( m + 1 ).",
      "SELECT n FROM ztab WHERE n = ( m ) UNION SELECT n FROM ztab WHERE n = ( m + 1 ) INTO TABLE @DATA(t).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const wheres = ["n = ( m + 1 ) * 2", "n = ( m ) + 1", "n = - ( m + 1 )", "n = ( m + 1", "n = (m + 1 )", "n = ( m + 1)", "n =( m + 1 )",
      "n = ( - - m )", "n = ( + m )", "n = ( m, 1 )", "n = ( m + 1 AS p )", "n = ( m = 1 )", "n = abs( m ) + 1", "n = ANY ( m )",
      "f = ( g ) && 'x'", "n BETWEEN ( m ) AND 5", "n BETWEEN 1 AND ( m + 1 )", "n BETWEEN abs( m ) + 1 AND 5", "f LIKE ( 'A' )",
      "f LIKE @v ESCAPE ( '#' )", "n IN ( ( m + 1 ), 5 )", "n IN ( 1, ( 5 ) )", "n IN ( abs( m ), 1 )"];
    const statements = [...wheres.map(where), having("SUM( m ) BETWEEN MIN( m ) AND MAX( m )")];
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });

  describe("an unknown host variable", () => {
    const texts = ["n = ( @nope )", "n = ( m + @nope )", "n = ( 1 + ( m + @nope ) )", "n = ( ( @nope ) )", "( n + 1 ) * 2 > ( @nope + 1 )"];
    const statements = texts.flatMap(t => [where(t), having(t), `DELETE FROM ztab WHERE ${t}.`, `UPDATE ztab SET g = 'A' WHERE ${t}.`]);
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.match(/^check_syntax: .*"?nope"? not found/);
      });
    }
  });

  describe("the nodes", () => {
    const tests: {text: string, expected: string}[] = [
      {text: "n = 5", expected: "SQLSource"},
      {text: "n = ( CASE WHEN m = 1 THEN 1 ELSE 2 END )", expected: "( SQLCase )"},
      {text: "n = ( SELECT n FROM ztab )", expected: "SQLSetOpGroup"},
      {text: "n = ( m )", expected: "( SQLFieldName )"},
      {text: "n = ( m + 1 )", expected: "( SQLFieldName + Constant )"},
      {text: "n = ( - abs( m ) )", expected: "( - SQLFunction )"},
      {text: "n = ( m + @i )", expected: "( SQLFieldName + @ SimpleFieldChain2 )"},
      {text: "n = ( ( m + 1 ) * 2 )", expected: "( SQLParenCalculation[( SQLFieldName + Constant )] * Constant )"},
    ];
    for (const {text, expected} of tests) {
      it(text, () => {
        expect(nodes(text)).to.equal(`SQLCompare[SQLFieldName SQLCompareOperator ${expected}]`);
      });
    }

    it("BETWEEN", () => {
      expect(nodes("n BETWEEN abs( m ) AND 5")).to.equal("SQLCompare[SQLFieldName BETWEEN SQLFunction AND SQLSource]");
    });
  });

  describe("many parentheses, the time must not grow exponentially", () => {
    const nest = (text: string) => "( ".repeat(20) + text + " )".repeat(20);
    for (const text of ["n = " + nest("m + 1"), nest("n + 1") + " = " + nest("m + 1"), nest("n = ( m + 1 )")]) {
      it(text, () => {
        expect(issues(where(text))).to.deep.equal([]);
      });
    }
  });

});
