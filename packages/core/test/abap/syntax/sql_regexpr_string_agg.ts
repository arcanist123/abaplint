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
   ${field("DAY", "<INTTYPE>D</INTTYPE><INTLEN>000016</INTLEN><DATATYPE>DATS</DATATYPE><LENG>000008</LENG>")}
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

const filename = "zfoobar.prog.abap";
const data = `DATA i TYPE i.
DATA c TYPE c LENGTH 10.
DATA str TYPE string.
DATA: BEGIN OF row, f TYPE c LENGTH 10, n TYPE i, END OF row.
DATA itab LIKE STANDARD TABLE OF row WITH EMPTY KEY.
`;

function buildRegistry(statement: string, version = "v816"): Registry {
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version}, rules: {parser_error: true, structure: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile(filename, data + statement));
  reg.addFile(new MemoryFile("ztab.tabl.xml", table)).parse();
  return reg;
}

function issues(statement: string, version?: string): string[] {
  return buildRegistry(statement, version).findIssues().map(i => i.getKey() + ": " + i.getMessage());
}

function select(column: string): string {
  return `SELECT ${column} AS p FROM ztab INTO TABLE @DATA(v).`;
}

function typeOf(column: string): AbstractType | undefined {
  const reg = buildRegistry(select(column));
  const obj = reg.getObject("PROG", "ZFOOBAR") as ABAPObject;
  const type = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(6, 1), filename)?.findVariable("v")?.getType();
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
    + node.getChildren().reduce((sum, child) => sum + count(child), 0);
  return count(new SyntaxLogic(reg, reg.getObject("PROG", "ZFOOBAR") as ABAPObject).run().spaghetti.getTop());
}

function possible(name: string, statements: string[]) {
  describe(name, () => {
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });
}

function notPossible(name: string, statements: string[]) {
  describe(name, () => {
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });
}

function unknownVariable(statements: string[]) {
  describe("an unknown variable is reported once", () => {
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.match(/^check_syntax: .*"?nope"? not found/);
      });
    }
  });
}

function readOnce(columns: string[]) {
  describe("the variable is read once", () => {
    for (const column of columns) {
      it(column, () => {
        expect(reads(select(column), "C")).to.equal(1);
      });
    }
  });
}

function types(tests: {column: string, type: string | undefined}[]) {
  describe("the type", () => {
    for (const {column, type} of tests) {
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
}

describe("ABAP SQL, functions with a regular expression and named parameters", () => {
  const like = "like_regexpr( pcre = 'a', value = f )";

  possible("parameters", [
    ...["like", "occurrences", "substring", "locate"].map(name => name + "_regexpr( pcre = 'a', value = f )"),
    "locate_regexpr_after( pcre = 'a', value = f )",
    "replace_regexpr( pcre = 'a', value = f, with = 'bb' )",
    "REPLACE_REGEXPR( WITH = 'bb', VALUE = f, PCRE = 'a' )",
    "like_regexpr( pcre = 'a',value = f )",
    "like_regexpr( pcre = 'a', value = f, case_sensitive = ' ' )",
    "occurrences_regexpr( pcre = 'a', value = f, case_sensitive = CHAR`X` )",
    "replace_regexpr( pcre = 'a', value = f, with = 'b', occurrence = 2, case_sensitive = @abap_true, start = 3 )",
    ...["substring_regexpr", "locate_regexpr", "locate_regexpr_after"].map(name =>
      name + "( group = 1, start = n, occurrence = @i, case_sensitive = 'X', value = f, pcre = 'a' )"),
  ].map(select));

  possible("arguments", [
    ...["g", "ztab~g", "@c", "@( c )", "CHAR`a`", "upper( g )", "f && 'x'", "( f )", "NULL", "CASE n WHEN 1 THEN 'a' ELSE g END",
      "substring_regexpr( pcre = 'a', value = f )"]
      .flatMap(a => [
        "replace_regexpr( pcre = " + a + ", value = f, with = 'b' )",
        "replace_regexpr( pcre = 'a', value = " + a + ", with = 'b' )",
        "replace_regexpr( pcre = 'a', value = f, with = " + a + " )",
      ]),
    ...["n + 1", "( n + 1 )", "abs( n )", "@( i + 1 )", "INT4`1`", "CASE n WHEN 1 THEN 1 ELSE 2 END", "NULL"]
      .map(a => "substring_regexpr( pcre = 'a', value = f, occurrence = " + a + ", start = " + a + ", group = " + a + " )"),
  ].map(select));

  possible("positions", [
    "1 + " + like, like + " * 2", "- " + like, "( " + like + " + 1 ) * 2", "abs( " + like + " )", "SUM( " + like + " )",
    "COUNT( DISTINCT substring_regexpr( pcre = 'a', value = f ) )", "CASE WHEN " + like + " = 1 THEN 1 END",
    "CASE n WHEN 1 THEN " + like + " ELSE 1 END", "SUM( n ) OVER( PARTITION BY " + like + " )",
  ].map(select));

  possible("statements", [
    ...[like + " = 1", like + " = '1'", like + " <> 0", "NOT " + like + " = 1", "n = " + like, "1 = " + like, like + " IN ( 1, 2 )",
      like + " BETWEEN 0 AND 1", "f = 'A' AND ( " + like + " = 1 OR n = 1 )", "like_regexpr( pcre = @c, value = f ) = @i",
      "substring_regexpr( pcre = 'a', value = f ) LIKE 'a'", "substring_regexpr( pcre = 'a', value = f ) IS NULL",
      "f = replace_regexpr( pcre = 'a', value = f, with = 'b' )"].flatMap(condition => [
      "SELECT n FROM ztab WHERE " + condition + " INTO TABLE @DATA(v).",
      "DELETE FROM ztab WHERE " + condition + ".",
    ]),
    "SELECT " + like + " FROM ztab INTO TABLE @DATA(v).",
    "SELECT " + like + " AS p, COUNT( * ) AS q FROM ztab GROUP BY " + like + " INTO TABLE @DATA(v).",
    "SELECT f FROM ztab GROUP BY f HAVING " + like + " = 1 INTO TABLE @DATA(v).",
    "SELECT f FROM ztab ORDER BY " + like + " DESCENDING INTO TABLE @DATA(v).",
    "SELECT a~n FROM ztab AS a INNER JOIN ztab AS b ON a~f = b~f AND like_regexpr( pcre = 'a', value = a~f ) = 1 INTO TABLE @DATA(v).",
    "SELECT " + like + " AS n FROM ztab UNION SELECT n FROM ztab INTO TABLE @DATA(v).",
    "WITH +c AS ( SELECT " + like + " AS p FROM ztab ) SELECT p FROM +c INTO TABLE @DATA(v).",
    "UPDATE ztab SET g = 'A' WHERE " + like + " = 1.",
  ]);

  notPossible("not possible", [
    "like_regexpr( 'a', f )", "like_regexpr( pcre = 'a' value = f )", "like_regexpr( pcre = 'a', value = f, )",
    "like_regexpr( pcre='a', value=f )", "like_regexpr( pcre = 'a', value = f)", "like_regexpr( pcre = 'a', value = f, nope = 1 )",
    "like_regexpr( pcre = 'a', value = f, start = 1 )", "occurrences_regexpr( pcre = 'a', value = f, occurrence = 1 )",
    "replace_regexpr( pcre = 'a', value = f, with = 'b', group = 1 )", "substring_regexpr( pcre = 'a', value = f, with = 'b' )",
    "replace_regexpr( pcre = 'a', value = f, with = 'b', ungreedy = 'X' )", "substr_regexpr( pcre = 'a', value = f )",
  ].map(select).concat("SELECT n FROM ztab WHERE " + like + " INTO TABLE @DATA(v)."));

  unknownVariable([
    "replace_regexpr( pcre = @nope, value = f, with = 'b' )", "replace_regexpr( pcre = 'a', value = @nope, with = 'b' )",
    "replace_regexpr( pcre = 'a', value = f, with = @nope )", "replace_regexpr( pcre = 'a', value = f, with = 'b', start = @( nope + 1 ) )",
    "like_regexpr( pcre = 'a', value = f, case_sensitive = @nope )", "substring_regexpr( pcre = 'a', value = f, group = @nope )",
    "CASE n WHEN 1 THEN like_regexpr( pcre = @nope, value = f ) END",
  ].map(select).concat("DELETE FROM ztab WHERE like_regexpr( pcre = @nope, value = f ) = 1."));

  readOnce(["like_regexpr( pcre = @c, value = f )", "replace_regexpr( pcre = 'a', value = f, with = @( c ) )"]);

  types([
    ...["like_regexpr", "occurrences_regexpr", "locate_regexpr", "locate_regexpr_after"]
      .map(name => ({column: name + "( pcre = 'a', value = f )", type: "i"})),
    {column: like + " + 1", type: "i"},
    {column: "SUM( " + like + " )", type: "i"},
    {column: "replace_regexpr( pcre = 'a', value = f, with = 'b' )", type: "string"},
    {column: "replace_regexpr( pcre = 'a', value = day, with = 'b' )", type: "string"},
    ...[
      {value: "f", type: "c LENGTH 10"},
      {value: "f && 'x'", type: "c LENGTH 11"},
      {value: "day", type: "d"},
      {value: "'ab '", type: "c LENGTH 3"},
      {value: "@sy-uname", type: "c LENGTH 12"},
      {value: "CHAR`abc`", type: "c LENGTH 3"},
      {value: "CASE n WHEN 1 THEN 'a' ELSE 'bb' END", type: "c LENGTH 2"},
      {value: "CAST( f AS SSTRING( 5 ) )", type: "string"},
      {value: "replace_regexpr( pcre = 'a', value = f, with = 'b' )", type: "string"},
      {value: "NULL", type: undefined},
    ].map(({value, type}) => ({column: "substring_regexpr( pcre = 'a', occurrence = 1, value = " + value + " )", type})),
  ]);

  it("the nodes", () => {
    expect(nodes("like_regexpr( pcre = 'a', value = f )", Expressions.SQLFunction)).to.deep.equal([
      "like_regexpr", "(", "pcre", "=", "SQLFunctionInput 'a'", ",", "value", "=", "SQLFunctionInput f", ")"]);
  });

  it("not possible in older releases", () => {
    expect(issues(select(like), "v756").join()).to.contain("parser_error");
    expect(issues(select(like), "v757")).to.deep.equal([]);
  });
});

describe("ABAP SQL, STRING_AGG with ORDER BY", () => {
  const agg = "string_agg( f, ',' ORDER BY f )";

  possible("sort keys", [
    ...["f", "f ASCENDING", "f DESCENDING", "n", "f, g", "f,g", "f ASCENDING, g DESCENDING", "f NULLS FIRST", "f DESCENDING NULLS LAST, n"]
      .flatMap(keys => ["string_agg( f, ',' ORDER BY " + keys + " )", "string_agg( f ORDER BY " + keys + " )"]),
    ...["f && g", "upper( f )", "( f )", "ztab~f", "@c", "'a'", "day", "CASE n WHEN 1 THEN f END"]
      .flatMap(a => ["string_agg( " + a + ", ',' ORDER BY f )", "string_agg( " + a + " ORDER BY f )"]),
    ...["@c", "@( c )", "CHAR`,`"].map(separator => "string_agg( f, " + separator + " ORDER BY f )"),
    "upper( " + agg + " )", "to_clob( " + agg + " )",
  ].map(select));

  possible("statements", [
    "SELECT " + agg + " FROM ztab INTO @str.",
    "SELECT SINGLE " + agg + " AS p FROM ztab INTO @DATA(v).",
    "SELECT g, " + agg + " AS p FROM ztab GROUP BY g INTO TABLE @DATA(v).",
    "SELECT g, string_agg( f, ',' ORDER BY n DESCENDING, f ) AS p FROM ztab GROUP BY g ORDER BY g INTO TABLE @DATA(v).",
    "SELECT g, " + agg + " AS p FROM ztab GROUP BY g ORDER BY p DESCENDING INTO TABLE @DATA(v).",
    "SELECT g FROM ztab GROUP BY g HAVING " + agg + " = 'a' INTO TABLE @DATA(v).",
    "SELECT g FROM ztab GROUP BY g ORDER BY " + agg + " INTO TABLE @DATA(v).",
    "SELECT " + agg + " AS p, string_agg( g, ';' ORDER BY g DESCENDING ) AS q, COUNT( * ) AS r FROM ztab INTO TABLE @DATA(v).",
    "SELECT CASE WHEN n = 1 THEN " + agg + " END AS p FROM ztab GROUP BY n INTO TABLE @DATA(v).",
    "SELECT FROM ztab FIELDS g, string_agg( f ORDER BY f ) AS p GROUP BY g INTO TABLE @DATA(v).",
    "SELECT g, string_agg( f ORDER BY n ) AS p FROM ztab GROUP BY g INTO @DATA(v).\nENDSELECT.",
    "SELECT string_agg( f, ',' ORDER BY n ) AS p FROM @itab AS x INTO TABLE @DATA(v).",
    "WITH +c AS ( SELECT f AS p, n AS q FROM ztab ) SELECT string_agg( p, ',' ORDER BY q ) AS r FROM +c INTO TABLE @DATA(v).",
  ]);

  notPossible("not possible", ["f, ',' ORDER BY f g", "f, ',' ORDER BY f,", "f, ',' ORDER BY", "f, ',', ORDER BY f", "f ORDER BY f, ','",
    "f, ',' ORDER BY upper( f )", "f, ',' ORDER BY n + 1", "f, ',' ORDER BY ( n )", "f, ',' ORDER BY 1", "f, ',' ORDER BY @i",
    "f, ',' ORDER BY PRIMARY KEY", "f, ',' ORDER BY (c)", "DISTINCT f, ',' ORDER BY f"]
    .map(args => select("string_agg( " + args + " )")));

  unknownVariable([
    select("string_agg( f, @nope ORDER BY f )"),
    select("string_agg( f && @nope ORDER BY f )"),
  ]);

  readOnce(["string_agg( f, @c ORDER BY f )"]);

  types([
    {column: agg, type: "string"},
    {column: "upper( " + agg + " )", type: "string"},
  ]);

  it("the nodes", () => {
    expect(nodes("string_agg( f, ',' ORDER BY g DESCENDING, n )", Expressions.SQLAggregation)).to.deep.equal([
      "string_agg", "(", "SQLFunctionInput f", ",", "SQLFunctionInput ','", "ORDER", "BY",
      "SQLFieldName g", "DESCENDING", ",", "SQLFieldName n", ")"]);
  });
});
