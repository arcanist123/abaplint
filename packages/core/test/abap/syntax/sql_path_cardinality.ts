import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ABAPObject} from "../../../src/objects/_abap_object";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";

const table = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <DD02V><TABNAME>ZTAB</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>TRANSP</TABCLASS></DD02V>
  <DD03P_TABLE>
   <DD03P><FIELDNAME>F</FIELDNAME><KEYFLAG>X</KEYFLAG><INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN>
    <DATATYPE>CHAR</DATATYPE><LENG>000010</LENG></DD03P>
   <DD03P><FIELDNAME>N</FIELDNAME><INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG></DD03P>
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

const cte = "WITH +c AS ( SELECT f, n FROM ztab ) WITH ASSOCIATIONS ( JOIN MANY TO ONE ztab AS _s ON _s~f = +c~f )";

function buildRegistry(statement: string): Registry {
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version: "v816"}, rules: {parser_error: true, structure: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile("zfoobar.prog.abap", "DATA c TYPE c LENGTH 10.\n" + statement));
  reg.addFile(new MemoryFile("ztab.tabl.xml", table)).parse();
  return reg;
}

function issues(statement: string): string[] {
  return buildRegistry(statement).findIssues().map(i => i.getKey() + ": " + i.getMessage());
}

function statementNode(statement: string) {
  return (buildRegistry(statement).getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0].getStatements()[1];
}

function list(filter: string): string {
  return `${cte}\n  SELECT \\_s${filter}-f FROM +c INTO TABLE @DATA(v).`;
}

describe("ABAP SQL, the cardinality in parentheses in the filter of a path", () => {

  describe("possible", () => {
    const filters = [
      "[ (1) ]",
      "[ (2) ]",
      "[ (01) ]",
      "[ (*) ]",
      "[ (1) INNER ]",
      "[ (2) INNER ]",
      "[ (*) INNER ]",
      "[ (1) LEFT OUTER ]",
      "[ (1) WHERE f = 'A' ]",
      "[ (*) WHERE f = @c ]",
      "[ (1) INNER WHERE f = 'A' ]",
      "[ (*) RIGHT OUTER WHERE f = @c AND n > 1 ]",
      "[ (1) ]\\_s[ (*) INNER ]",
      "[ (1)\n    INNER ]",
      // as before
      "[ INNER ]",
      "[ MANY TO ONE ]",
      "[ INNER MANY TO ONE WHERE f = 'A' ]",
      "[ f = 'A' ]",
      "[ WHERE f = 'A' ]",
      "[ ( f = 'A' OR n = 1 ) AND n < 5 ]",
    ];
    const statements = [
      ...filters.map(list),
      `${cte}\n  SELECT x~n, x~\\_s[ (1) ]-f FROM +c AS x INTO TABLE @DATA(v).`,
      `${cte}\n  SELECT x~f FROM +c\\_s[ (1) INNER ] AS x INTO TABLE @DATA(v).`,
      `${cte}\n  SELECT n FROM +c WHERE \\_s[ (1) INNER ]-f = 'A' INTO TABLE @DATA(v).`,
      `${cte},\n  +d AS ( SELECT f FROM +c ) WITH ASSOCIATIONS ( +c~\\_s[ (1) ] AS _z )\n  SELECT \\_z-f FROM +d INTO TABLE @DATA(v).`,
      "SELECT \\_s[ (1) INNER ]-f FROM voided INTO TABLE @DATA(v).",
      "SELECT \\_s( p = @c )[ (1) ]-f FROM voided INTO TABLE @DATA(v).",
      "SELECT x~f FROM voided\\_s[ (*) ] AS x INTO TABLE @DATA(v).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }
  });

  describe("not possible", () => {
    const filters = [
      "[ ( 1 ) INNER ]",
      "[ ( 1 ) ]",
      "[ (1 ) INNER ]",
      "[ ( 1) INNER ]",
      "[ ( * ) INNER ]",
      "[(1) INNER ]",
      "[ (1)INNER ]",
      "[ (1)]",
      "[ (0) INNER ]",
      "[ (3) INNER ]",
      "[ (12) INNER ]",
      "[ (c) INNER ]",
      "[ () INNER ]",
      "[ (1) f = 'A' ]",
      "[ (1) INNER f = 'A' ]",
    ];
    for (const filter of filters) {
      it(filter, () => {
        expect(issues(list(filter)).join()).to.contain("parser_error");
      });
    }
  });

  it("an unknown host variable behind the cardinality", () => {
    const found = issues(list("[ (1) INNER WHERE f = @nope ]"));
    expect(found.length).to.equal(1);
    expect(found[0]).to.contain("check_syntax").and.to.contain("nope");
  });

  it("the statement is a loop, or not", () => {
    expect(statementNode(list("[ (1) INNER ]")).get()).to.be.instanceof(Statements.With);
    expect(statementNode(`${cte}\n  SELECT \\_s[ (1) ]-f FROM +c INTO @DATA(v).`).get()).to.be.instanceof(Statements.WithLoop);
    expect(statementNode("SELECT \\_s[ (1) ]-f FROM voided INTO TABLE @DATA(v).").get()).to.be.instanceof(Statements.Select);
    expect(statementNode("SELECT \\_s[ (1) ]-f FROM voided INTO @DATA(v).").get()).to.be.instanceof(Statements.SelectLoop);
  });

  it("the nodes of the filter", () => {
    const segment = statementNode(list("[ (*) INNER WHERE f = 'A' ]")).findFirstExpression(Expressions.SQLPathSegment);
    expect(segment?.findDirectExpression(Expressions.SQLPathCardinality)?.concatTokens()).to.equal("(*)");
    expect(segment?.findDirectExpression(Expressions.SQLPathJoinType)?.concatTokens()).to.equal("INNER");
    expect(segment?.findDirectExpression(Expressions.SQLCond)?.concatTokens()).to.equal("f = 'A'");
  });

  it("the cardinality alone is no dynamic condition", () => {
    const segment = statementNode(list("[ (1) ]")).findFirstExpression(Expressions.SQLPathSegment);
    expect(segment?.findDirectExpression(Expressions.SQLPathCardinality)?.concatTokens()).to.equal("(1)");
    expect(segment?.findFirstExpression(Expressions.SQLCond)).to.equal(undefined);
  });

});
