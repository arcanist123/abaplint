import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ABAPFile} from "../../../src/abap/abap_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {StructureType, TableType, VoidType} from "../../../src/abap/types/basic";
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
   ${field("G", "<INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>")}
   ${field("N", "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>")}
   ${field("M", "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>")}
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

const filename = "zfoobar.prog.abap";
const cte = "WITH +c AS ( SELECT f, g, n, m FROM ztab ) WITH ASSOCIATIONS ( JOIN MANY TO ONE ztab AS _s ON _s~f = +c~f )\n  ";

function buildRegistry(statement: string): Registry {
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version: "v816"}, rules: {parser_error: true, structure: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile(filename, "DATA c TYPE c LENGTH 10.\n" + statement));
  reg.addFile(new MemoryFile("ztab.tabl.xml", table)).parse();
  return reg;
}

function issues(statement: string): string[] {
  return buildRegistry(statement).findIssues().map(i => i.getKey() + ": " + i.getMessage());
}

function select(column: string): string {
  return `${cte}SELECT ${column} AS p FROM +c AS x INTO TABLE @DATA(v).`;
}

function condition(text: string): string {
  return select("CASE WHEN " + text + " THEN 1 END");
}

function where(text: string): string {
  return `${cte}SELECT f FROM +c AS x WHERE ${text} INTO TABLE @DATA(v).`;
}

function join(text: string): string {
  return `${cte}SELECT x~f FROM +c AS x INNER JOIN ztab AS z ON ${text} INTO TABLE @DATA(v).`;
}

/** the operands of the first comparison, or of the first CASE, each with its text */
function nodes(statement: string, type: typeof Expressions.SQLCompare | typeof Expressions.SQLCase): string[] {
  const file = (buildRegistry(statement).getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0] as ABAPFile;
  const node = file.getStatements().find(s => s.get() instanceof Statements.Select)?.findFirstExpression(type);
  return (node?.getChildren() || []).map(c =>
    (c instanceof ExpressionNode ? c.get().constructor.name + " " : "") + c.concatTokens());
}

describe("ABAP SQL, a path as an operand", () => {

  describe("possible", () => {
    const columns = [
      "CASE \\_s-f WHEN 'A' THEN 1 ELSE 2 END",
      "CASE x~\\_s-n WHEN \\_s-m THEN 1 WHEN x~\\_s-n THEN 2 ELSE 3 END",
      "CASE WHEN n = 1 THEN \\_s-f ELSE x~\\_s-f END",
      "CASE WHEN n = 1 THEN 'A' ELSE \\_s\\_s-f END",
      "CASE WHEN n = 1 THEN 1 ELSE \\_s-n + 1 END",
      "CASE WHEN n = 1 THEN - \\_s-n ELSE ( \\_s-n + 1 ) * 2 END",
      "CASE WHEN n = 1 THEN ( \\_s-n ) END",
      "CASE WHEN n = 1 THEN \\_s-f && 'x' ELSE \\_s[ f = @c ]-f END",
    ];
    const conditions = ["f = \\_s-f", "f <> x~\\_s-f", "f = \\_s\\_s-f", "f = \\_s[ f = @c ]-f", "n > \\_s-n * 2 + m", "n > m + \\_s-n",
      "f = \\_s-f && 'x'", "f = g && \\_s-f", "n BETWEEN \\_s-n AND \\_s-n + 1", "n + \\_s-n > \\_s-m", "\\_s-f IS NULL",
      "\\_s-f = \\_s-g AND n > \\_s-n"];
    const wheres = ["f = x~\\_s-f", "f <> x~\\_s-f", "f = x~\\_s\\_s-f", "f = x~\\_s[ f = @c ]-f", "\\_s-f = x~\\_s-f",
      "f = x~\\_s-f AND n = 1", "f BETWEEN x~\\_s-f AND x~\\_s-g", "f NOT BETWEEN 'A' AND x~\\_s-f", "n + \\_s-n > 5",
      "n - x~\\_s-n * 2 > x~\\_s-n",
      "\\_s-n + \\_s-m > 5", "f && \\_s-f = 'AB'", "EXISTS ( SELECT f FROM ztab WHERE g = x~\\_s-f )"];
    const statements = [...columns.map(select), ...conditions.map(condition), ...wheres.map(where),
      cte + "SELECT f FROM +c AS x GROUP BY f, x~\\_s-f HAVING f = x~\\_s-f INTO TABLE @DATA(v).",
      cte + "SELECT f FROM +c AS x GROUP BY f, x~\\_s-n HAVING MAX( n ) BETWEEN x~\\_s-n AND 5 INTO TABLE @DATA(v).",
      "SELECT f FROM i_view AS x WHERE f = x~\\_s-f INTO TABLE @DATA(v).",
      "SELECT f FROM i_view ORDER BY CASE \\_s-f WHEN 'A' THEN 1 ELSE 2 END INTO TABLE @DATA(v).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
      });
    }

    it("the statement is a loop, or not", () => {
      const file = buildRegistry("SELECT f FROM i_view AS x WHERE f = x~\\_s-f INTO @DATA(v).\nENDSELECT.").getFirstObject() as ABAPObject;
      expect(file.getABAPFiles()[0].getStatements().slice(1).map(s => s.get().constructor.name)).to.deep.equal(["SelectLoop", "EndSelect"]);
    });
  });

  describe("not possible", () => {
    // outside of CASE a column on the right side needs the name of its source in front, a path too
    const wheres = ["f = \\_s-f", "f BETWEEN \\_s-f AND 'B'", "f NOT BETWEEN 'A' AND \\_s-f", "n = x~\\_s-n + 1", "n = 1 + x~\\_s-n",
      "f = ANY x~\\_s-f", "f LIKE x~\\_s-f", "f IN ( x~\\_s-f, 'A' )", "f = x~\\_s", "n + \\_s > 5"];
    const statements = [...wheres.map(where),
      ...["f LIKE \\_s-f", "f IN ( \\_s-f, 'A' )", "f = \\_s", "n > \\_s-n +"].map(condition),
      ...["z~f = x~\\_s-f", "z~f = \\_s-f", "z~f BETWEEN 'A' AND x~\\_s-f", "z~n + x~\\_s-n = 5", "( z~f = x~\\_s-f )"].map(join),
      select("CASE \\_s WHEN 'A' THEN 1 END"),
      cte + "SELECT f FROM +c AS x GROUP BY f, x~\\_s-f HAVING f = \\_s-f INTO TABLE @DATA(v).",
    ];
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.contain("parser_error");
      });
    }
  });

  describe("an unknown host variable in the filter", () => {
    const statements = [
      ...["CASE \\_s[ f = @nope ]-f WHEN 'A' THEN 1 END", "CASE n WHEN \\_s[ f = @nope ]-n THEN 1 END",
        "CASE WHEN n = 1 THEN \\_s[ f = @nope ]-f END", "CASE WHEN n = 1 THEN 'A' ELSE x~\\_s[ f = @nope ]-f END"].map(select),
      ...["f = \\_s[ f = @nope ]-f", "\\_s[ f = @nope ]-f = 'A'", "n BETWEEN 1 AND \\_s[ f = @nope ]-n"].map(condition),
      ...["f = x~\\_s[ f = @nope ]-f", "\\_s[ f = @nope ]-f = 'A'", "n + \\_s[ f = @nope ]-n > 5",
        "n BETWEEN x~\\_s[ f = @nope ]-n AND 5", "f = x~\\_s[ f = 'A' AND g = @( nope ) ]-f"].map(where),
    ];
    for (const statement of statements) {
      it(statement, () => {
        const found = issues(statement);
        expect(found.length).to.equal(1);
        expect(found[0]).to.match(/^check_syntax: .*"?nope"? not found/);
      });
    }
  });

  it("the nodes", () => {
    expect(nodes("SELECT f FROM i_view AS x WHERE f = x~\\_s-f INTO TABLE @DATA(v).", Expressions.SQLCompare)).to.deep.equal(
      ["SQLFieldName f", "SQLCompareOperator =", "SQLPathForColumn x~\\_s-f"]);
    expect(nodes("SELECT f FROM i_view AS x WHERE n + \\_s-n BETWEEN x~\\_s-n AND 5 INTO TABLE @DATA(v).",
                 Expressions.SQLCompare)).to.deep.equal(
      ["SQLFieldName n", "+", "SQLPathForColumn \\_s-n", "BETWEEN", "SQLPathForColumn x~\\_s-n", "AND", "SQLSource 5"]);
    expect(nodes("SELECT CASE \\_s-n WHEN \\_s-m THEN \\_s-f ELSE \\_s-g END AS p FROM i_view INTO TABLE @DATA(v).",
                 Expressions.SQLCase)).to.deep.equal(
      ["CASE", "SQLPathForColumn \\_s-n", "WHEN", "SQLPathForColumn \\_s-m", "THEN", "SQLPathForColumn \\_s-f",
        "ELSE", "SQLPathForColumn \\_s-g", "END"]);
  });

  describe("types, the one of a path is not known", () => {
    const types: {column: string, type: string}[] = [
      {column: "CASE x~\\_s-f WHEN 'A' THEN 1 ELSE a~n END", type: "i"},
      {column: "CASE WHEN a~f = x~\\_s-f THEN a~f ELSE 'A' END", type: "c LENGTH 10"},
      {column: "CASE WHEN a~n = 1 THEN x~\\_s-f ELSE 'A' END", type: "void"},
      {column: "CASE WHEN a~n = 1 THEN 1 ELSE x~\\_s-n + 1 END", type: "void"},
    ];
    for (const {column, type} of types) {
      it(column, () => {
        const reg = buildRegistry(`SELECT ${column} AS p FROM ztab AS a INNER JOIN i_view AS x ON x~f = a~f INTO TABLE @DATA(v).`);
        const scope = new SyntaxLogic(reg, reg.getObject("PROG", "ZFOOBAR") as ABAPObject).run().spaghetti;
        const found = scope.lookupPosition(new Position(1, 1), filename)?.findVariable("v")?.getType();
        const row = found instanceof TableType ? found.getRowType() : undefined;
        const component = row instanceof StructureType ? row.getComponentByName("p") : undefined;
        expect(component instanceof VoidType ? "void" : component?.toABAP()).to.equal(type);
      });
    }
  });
});
