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
DATA: i TYPE i, v TYPE c LENGTH 3, r TYPE REF TO i, o TYPE REF TO lcl, ra TYPE RANGE OF i, rc TYPE RANGE OF ztab-f, dy TYPE string.
DATA: BEGIN OF st, a TYPE i, END OF st.
DATA et TYPE STANDARD TABLE OF ztab WITH EMPTY KEY.
DATA cu TYPE cursor.
`;
const cte = "WITH +c AS ( SELECT f, g, n, m FROM ztab ) WITH ASSOCIATIONS ( JOIN MANY TO ONE ztab AS _s ON _s~f = +c~f )\n  ";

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
const having = (text: string) => `SELECT f FROM ztab GROUP BY f, n HAVING ${text} INTO TABLE @DATA(t).`;
const join = (text: string) => `SELECT a~f FROM ztab AS a INNER JOIN ztab AS b ON ${text} INTO TABLE @DATA(t).`;
const condition = (text: string) => `SELECT CASE WHEN ${text} THEN 1 ELSE 2 END AS p FROM ztab INTO TABLE @DATA(t).`;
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

describe("ABAP SQL, the left side of a comparison", () => {

  describe("possible", () => {
    const wheres = [
      // operands
      "n + abs( m ) > 5", "abs( n ) + 1 > 5", "( n + 1 ) * 2 > 5", "n * ( m + 1 ) > 5", "- n > 5", "n + @sy-tabix > 5",
      "n + @( i + 1 ) > 5", "n - @st-a > 5", "n + @o->a > 5", "n + @r->* > 5", "abs( n ) * abs( m ) > 5", "n + CAST( m AS INT4 ) > 5",
      "n + CASE WHEN m = 1 THEN 1 ELSE 2 END > 5", "CASE WHEN m = 1 THEN 1 ELSE 2 END + n > 5", "n + INT4`5` > 5",
      "abs( n ) + ztab~m > 5", "@i + abs( n ) > 5", "@i * ( n + 1 ) > 5", "5 + abs( n ) > 5", "( @i + n ) * 2 > 5",
      // parentheses
      "( ( n + 1 ) * 2 ) > 5", "( ( n + 1 ) * ( m - 1 ) ) * 2 > 5", "( n ) + 1 > 5", "( 5 ) > 5", "( @i ) > 5", "( ( ( n ) ) ) = 5",
      // a sign, and the blanks
      "- ( n + 1 ) * 2 > 5", "- ( - n ) > 5", "- @i + n > 5", "-n > 5", "-ztab~n > 5", "- abs( n ) + 1 > 5", "- INT4`5` + n > 5",
      "- CASE WHEN m = 1 THEN 1 ELSE 2 END > 5", "- 5 + n > 5", "-n + m > 5", "-abs( n ) > 5", "n -m > 5", "n -abs( m ) > 5",
      "abs( n ) -m > 5", "( n + 1 ) -m > 5", "n - -1 > 5",
      // &&
      "f && ( g && 'x' ) = 'A'", "( f && g ) = 'A'", "( f && g ) && 'x' = 'A'", "f && CHAR`x` = 'A'", "'x' && ( f && g ) = 'A'",
      "@v && ( f && g ) = 'A'", "( f ) && 'x' = 'A'", "f && 'a' & 'b' = 'A'", "'a' & 'b' && f = 'A'",
      // what follows
      "( f ) = 'A'", "( ( f ) ) LIKE 'A' ESCAPE '#'", "( f ) IS INITIAL", "( ( f ) ) IS NOT NULL", "( f ) NOT BETWEEN 'A' AND 'B'",
      "( ( f ) ) IN ( 'A', 'B' )", "( ( f ) ) NOT IN ( 'A' )", "( ( f ) ) IN @rc", "( ( f ) ) IN ( SELECT f FROM ztab )",
      "( ( ( f ) ) ) IN ( SELECT f FROM ztab )", "( ( ( ( f ) ) ) ) NOT IN ( SELECT f FROM ztab )",
      "( ( f ) ) = ( SELECT f FROM ztab WHERE f = 'A' )", "( ( f ) ) = ANY ( SELECT f FROM ztab )", "( upper( f ) ) IN ( 'A' )",
      "( n + 1 ) * 2 BETWEEN 1 AND @i", "- n IN ( 1, 2 )", "abs( n ) + 1 IN @ra", "( n + 1 ) * 2 IN ( SELECT n FROM ztab )",
      "( n + 1 ) * 2 = ( SELECT MAX( n ) FROM ztab )", "abs( n ) + 1 IS NOT NULL", "( n + 1 ) * 2 <> ztab~m", "- n GE @i",
      // next to conditions in parentheses
      "( n + 1 ) * 2 > 5 AND ( n = 1 OR m = 2 )", "( n = 1 OR m = 2 ) AND ( n + 1 ) * 2 > 5", "( ( n + 1 ) * 2 > 5 )", "( ( n ) > 5 )",
      "( ( ( n ) ) > 5 AND ( ( m ) ) = 1 )", "NOT ( n + 1 ) * 2 > 5", "NOT ( ( n + 1 ) * 2 > 5 )", "NOT - n > 5",
      "( ( ( n + 1 ) * 2 > 5 OR - n = 1 ) AND m = 1 )", "(dy) AND ( n + 1 ) * 2 > 5", "( (dy) AND abs( n ) + 1 > 5 )",
    ];
    const havings = ["SUM( m ) + 1 > 5", "( SUM( m ) + 1 ) * 2 > 5", "- SUM( m ) < 5", "n + SUM( m ) > 5", "COUNT( * ) - n > 5",
      "SUM( m ) * ( MAX( m ) + @i ) > 5", "( COUNT( * ) ) > 1", "abs( SUM( m ) ) + 1 > 5", "SUM( m ) -MAX( m ) > 5"];
    const joins = ["( a~n + 1 ) * 2 > b~m", "- a~n = b~m", "abs( a~n ) + b~n > 5", "( ( a~f ) ) = b~f", "( a~f = b~f AND ( a~n ) = 1 )",
      "a~n + @i = b~n"];
    const conditions = ["( n + 1 ) * 2 > 5", "n + abs( m ) > m", "- n > m", "( n ) = ( m )", "( ( n + 1 ) * 2 > 5 AND ( m = 1 ) )",
      "( ( f ) ) IN ( 'A' )", "( CASE WHEN n = 1 THEN 1 ELSE 2 END + 1 ) * 2 > 5"];
    const paths = ["abs( n ) + \\_s-n > 5", "( \\_s-n + 1 ) * 2 > 5", "- \\_s-n > 5", "( \\_s-f ) = 'A'",
      "\\_s[ ( n + 1 ) * 2 > 5 ]-n > 5"];
    const statements = [...wheres.map(where), ...havings.map(having), ...joins.map(join), ...conditions.map(condition), ...paths.map(path),
      "SELECT f FROM ztab WHERE abs( n ) + 1 > 5 INTO @DATA(t).\nENDSELECT.",
      "UPDATE ztab SET g = 'A' WHERE ( n + 1 ) * 2 > @i.",
      "DELETE FROM ztab WHERE ( n + @i ) * 2 > 5 AND - n < 5.",
      "DELETE FROM ztab WHERE ( ( f ) ) IN ( 'A' ).",
      "SELECT f FROM ztab AS a WHERE EXISTS ( SELECT f FROM ztab WHERE ( a~f ) = ztab~f AND - n < 5 ) INTO TABLE @DATA(t).",
      "WITH +c AS ( SELECT f, n FROM ztab WHERE abs( n ) + 1 > 5 ) SELECT f FROM +c WHERE ( +c~n + 1 ) * 2 > 5 INTO TABLE @DATA(t).",
      "SELECT f FROM ztab FOR ALL ENTRIES IN @et WHERE ( f ) = @et-f INTO TABLE @DATA(t).",
      "OPEN CURSOR @cu FOR SELECT f FROM ztab WHERE ( n + 1 ) * 2 > 5.",
      "SELECT f FROM ztab WHERE n = 1 UNION SELECT f FROM ztab WHERE - n < 5 INTO TABLE @DATA(t).",
      "SELECT * FROM ztab INTO TABLE et WHERE ( n ) > i.",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const wheres = ["abs( n ) -1 > 5", "( n + 1 ) -1 > 5", "n -( m + 1 ) > 5", "n -@i > 5", "abs( n ) +m > 5", "- - n > 5", "- -n > 5",
      "+ n > 5", "n + - m > 5", "-( n + 1 ) > 5", "n + '5' > 5", "n + > 5", "( n + 1 ) 2 > 5", "(n + 1 ) * 2 > 5", "( n + 1 )* 2 > 5",
      "( n = 1 ) * 2 > 5", "( n + 1 )", "( ( n + 1 ) )", "(n) = 5", "upper( f ) && 'x' = 'A'", "f && upper( g ) = 'A'",
      "n + 1 AS p > 5"];
    const statements = [...wheres.map(where), join("a~n + \\_s-n = 5"), path("-\\_s-n > 5")];
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });

  describe("an unknown host variable", () => {
    const texts = ["n + @nope > 5", "( n + @nope ) * 2 > 5", "( 1 + ( n + @nope ) ) > 5", "( ( @nope ) ) > 5", "abs( n ) + @nope > 5",
      "- @nope + n > 5", "n + ( @nope ) > 5", "( n + 1 ) * 2 > @nope"];
    const statements = texts.flatMap(t => [where(t), having(t), condition(t), `DELETE FROM ztab WHERE ${t}.`,
      `UPDATE ztab SET g = 'A' WHERE ${t}.`]);
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.match(/^check_syntax: .*"?nope"? not found/);
      });
    }

    it("an unknown column behind a sign in DELETE", () => {
      expect(issues("DELETE FROM ztab WHERE - nope > 5.").length).to.equal(1);
    });
  });

  describe("the nodes", () => {
    const right = "SQLCompareOperator SQLSource";
    const tests: {text: string, expected: string}[] = [
      {text: "n = 5", expected: `SQLCompare[SQLFieldName ${right}]`},
      {text: "n + 1 > 5", expected: `SQLCompare[SQLFieldName + Integer ${right}]`},
      {text: "f && 'x' = 'A'", expected: `SQLCompare[SQLFieldName && ConstantString ${right}]`},
      {text: "abs( n ) = 1", expected: `SQLCompare[SQLFunction ${right}]`},
      {text: "( n = 1 )", expected: `( SQLCond[SQLCompare[SQLFieldName ${right}]] )`},
      {text: "n + abs( m ) > 5", expected: `SQLCompare[SQLFieldName + SQLFunction ${right}]`},
      {text: "n + @i > 5", expected: `SQLCompare[SQLFieldName + @ SimpleSource3 ${right}]`},
      {text: "- n > 5", expected: `SQLCompare[- SQLFieldName ${right}]`},
      {text: "( f ) = 'A'", expected: `SQLCompare[( SQLFieldName ) ${right}]`},
      {text: "( n + 1 ) * 2 > 5", expected: `SQLCompare[( SQLFieldName + Constant ) * Integer ${right}]`},
      {text: "( 2 * ( n + 1 ) ) > 5", expected: `SQLCompare[( Constant * SQLParenCalculation[( SQLFieldName + Constant )] ) ${right}]`},
      {text: "( ( n + 1 ) * 2 > 5 )", expected: `( SQLCond[SQLCompare[( SQLFieldName + Constant ) * Integer ${right}]] )`},
    ];
    for (const {text, expected} of tests) {
      it(text, () => {
        expect(nodes(text)).to.equal(expected);
      });
    }
  });

  describe("many parentheses, the time must not grow exponentially", () => {
    const nest = (text: string) => "( ".repeat(20) + text + " )".repeat(20);
    for (const text of [nest("n + 1") + " > 5", nest("n + 1 > 5"), nest("( n + 1 ) * 2 > 5")]) {
      it(text, () => {
        expect(issues(where(text))).to.deep.equal([]);
      });
    }
  });

});
