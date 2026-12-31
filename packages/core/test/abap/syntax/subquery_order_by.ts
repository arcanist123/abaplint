import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

function table(name: string, field: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>${name}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>F</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
    <DD03P>
     <FIELDNAME>${field}</FIELDNAME>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
}

// "#" is a select from another table with ORDER BY
function registry(statement: string) {
  const code = statement.replace(/#/g, "SELECT f FROM zother ORDER BY h");
  const abap = `REPORT zfoo.\nDATA n TYPE i.\nDATA name TYPE string.\n${code}`;
  return new Registry().addFiles([
    new MemoryFile("zfoo.prog.abap", abap),
    new MemoryFile("ztab.tabl.xml", table("ZTAB", "G")),
    new MemoryFile("zother.tabl.xml", table("ZOTHER", "H")),
  ]).parse();
}

function issues(statement: string): string[] {
  return registry(statement).findIssues()
    .filter(i => ["check_syntax", "parser_error"].includes(i.getKey())).map(i => i.getMessage());
}

function reads(statement: string, name: string): Set<number> {
  const reg = registry(statement);
  const found = new Set<number>();
  const collect = (node: ISpaghettiScopeNode): void => {
    node.getData().references
      .filter(r => r.referenceType === ReferenceType.DataReadReference && r.position.getName().toLowerCase() === name)
      .forEach(r => found.add(r.position.getStart().getCol()));
    node.getChildren().forEach(collect);
  };
  const program = reg.getObject("PROG", "ZFOO") as ABAPObject;
  collect(new SyntaxLogic(reg, program).run().spaghetti.getTop());
  return found;
}

const into = " INTO TABLE @DATA(tab).";

// "$" is the subquery
const statements = [
  `SELECT f FROM ztab WHERE f IN $${into}`,
  `SELECT f FROM ztab WHERE EXISTS $${into}`,
  `SELECT f FROM ztab WHERE f = $${into}`,
  `SELECT f FROM ztab WHERE f = ALL $${into}`,
  `SELECT f FROM ztab WHERE f IN ( $ )${into}`,
  `SELECT f FROM ztab WHERE EXISTS ( $ )${into}`,
  `SELECT f FROM ztab GROUP BY f HAVING f IN $${into}`,
  `SELECT f FROM ztab WHERE f IN $ UNION SELECT f FROM ztab${into}`,
  `SELECT f FROM ztab UNION SELECT f FROM ztab WHERE f IN $${into}`,
  `SELECT f FROM ztab WHERE f IN $ ORDER BY f${into}`,
  `SELECT f FROM ztab WHERE f IN ( SELECT f FROM zother WHERE f IN $ ORDER BY f )${into}`,
  `WITH +c AS ( SELECT f FROM ztab WHERE f IN $ ) SELECT f FROM +c${into}`,
  `WITH +c AS ( SELECT f FROM ztab ) SELECT f FROM +c WHERE f IN $${into}`,
  "UPDATE ztab SET g = 'X' WHERE f IN $.",
  "UPDATE ztab SET g = 'X' WHERE EXISTS $.",
  "DELETE FROM ztab WHERE f IN $.",
  "DELETE FROM ztab WHERE EXISTS $.",
  "DELETE FROM ztab WHERE f IN $ ORDER BY f UP TO 1 ROWS.",
];

describe("syntax.ts, a subquery with ORDER BY", () => {

  for (const statement of statements) {
    it(statement, () => {
      const fill = (subquery: string) => statement.replace("$", () => subquery);
      expect(issues(fill("( # )"))).to.deep.equal([]);
      const valid = fill("( # UP TO @n ROWS OFFSET @n )");
      expect(issues(valid)).to.deep.equal([]);
      expect(reads(valid, "n").size).to.equal(2);
      const dynamic = fill("( SELECT f FROM zother ORDER BY (name) UP TO @( n + 1 ) ROWS )");
      expect(issues(dynamic)).to.deep.equal([]);
      expect(reads(dynamic, "n").size).to.equal(1);
      expect(reads(dynamic, "name").size).to.equal(1);

      for (const invalid of ["# UP TO @nope ROWS", "# UP TO 1 ROWS OFFSET @nope", "SELECT f FROM zother ORDER BY (nope)"]) {
        const messages = issues(fill(`( ${invalid} )`));
        expect(messages.length, invalid).to.be.greaterThan(0);
        expect(messages.join().toLowerCase(), invalid).to.contain("nope");
      }
    });
  }

  it("OPEN CURSOR", () => {
    expect(issues("OPEN CURSOR @DATA(cursor) FOR SELECT f FROM ztab WHERE f IN ( # UP TO @n ROWS ).")).to.deep.equal([]);
  });

  it("OFFSET of the outer SELECT", () => {
    const outer = "SELECT f FROM ztab WHERE f IN ( # ) ORDER BY f INTO TABLE @DATA(tab) UP TO 1 ROWS OFFSET ";
    expect(issues(outer + "@n.")).to.deep.equal([]);
    expect(reads(outer + "@n.", "n").size).to.equal(1);
    expect(issues(outer + "@nope.").length).to.equal(1);
  });

  it("the column of DELETE ... ORDER BY is still checked", () => {
    expect(issues("DELETE FROM ztab WHERE f IN ( # ) ORDER BY h.").length).to.equal(1);
    expect(issues("DELETE FROM ztab ORDER BY h.").length).to.equal(1);
  });

  it("the rows of the outer SELECT are typed as before", () => {
    expect(issues(`SELECT f, g FROM ztab WHERE f IN ( # UP TO 1 ROWS )${into}
LOOP AT tab INTO DATA(row).
  WRITE: / row-f, row-g.
ENDLOOP.`)).to.deep.equal([]);
  });

  it("aggregates and GROUP BY of the subquery make no loop out of a SELECT, and no single row out of a loop", () => {
    expect(issues("SELECT f FROM ztab WHERE f IN ( SELECT MAX( f ) AS m FROM zother GROUP BY h ORDER BY m ) INTO @DATA(row).\nENDSELECT."))
      .to.deep.equal([]);
    expect(issues("SELECT COUNT( * ) FROM ztab WHERE f IN ( SELECT f FROM zother GROUP BY f ORDER BY f ) INTO @DATA(count)."))
      .to.deep.equal([]);
  });

});
