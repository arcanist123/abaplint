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

// "#" is a select from another table
function registry(statement: string) {
  const code = statement.replace(/#/g, "SELECT f, h FROM zother");
  const abap = `REPORT zfoo.\nDATA x TYPE c LENGTH 10.\nDATA y TYPE c LENGTH 10.\nDATA name TYPE string.\n${code}`;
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

const where = (condition: string) => `SELECT f FROM ztab WHERE ${condition} INTO TABLE @DATA(tab).`;

describe("check_syntax, several operands in front of IN and a subquery", () => {
  const valid = [
    "( f, g ) IN ( ( 'A', 'B' ), ( @x, @y ) )",
    "( f, g ) IN ( ( @x, @( y ) ) )",
    "( upper( f ), 'A' ) IN ( ( f, concat( g, @x ) ) )",
    "( f, g ) IN ( # )",
    "( f, g ) IN ( ( # ORDER BY f UP TO 1 ROWS ) )",
    "( f, g ) IN ( # UNION # )",
    "( f, g ) IN ( SELECT f, MAX( h ) FROM zother GROUP BY f )",
    "( f, g ) IN ( SELECT FROM zother FIELDS DISTINCT f, h )",
    "( f, g ) IN ( SELECT (name) FROM zother )",
    "( f, g ) <> ALL ( # )",
    "( f, g ) = ( SELECT f, h FROM zother WHERE h = ztab~g )",
    "NOT ( ( f, g ) IN ( ( 'A', 'B' ) ) AND ( f ) = @x )",
    "( f ) IN ( SELECT f FROM zother )",
    "( f, CASE WHEN g = @x THEN 'A' ELSE 'B' END ) IN ( ( 'A', 'B' ) )",
  ];
  for (const condition of valid) {
    it("valid, " + condition, () => {
      expect(issues(where(condition))).to.deep.equal([]);
      expect(issues(`DELETE FROM ztab WHERE ${condition}.`), "DELETE").to.deep.equal([]);
      expect(issues(`UPDATE ztab SET g = 'A' WHERE ${condition}.`), "UPDATE").to.deep.equal([]);
    });
  }

  const count = [
    "( f, g ) IN ( ( 'A', 'B', 'C' ) )",
    "( f, g, 'X' ) IN ( ( 'A', 'B', 'C' ), ( 'A', 'B' ) )",
    "( f, g ) IN ( SELECT f FROM zother )",
    "( f, g ) IN ( ( SELECT f, h, h FROM zother ORDER BY f ) )",
    "( f, g ) = ( SELECT FROM zother FIELDS f )",
    "( f, g ) IN ( SELECT f FROM zother UNION SELECT f FROM zother )",
  ];
  for (const condition of count) {
    it("number of columns, " + condition, () => {
      for (const code of [where(condition), `DELETE FROM ztab WHERE ${condition}.`, `UPDATE ztab SET g = 'A' WHERE ${condition}.`]) {
        const found = issues(code);
        expect(found.length, code).to.equal(1);
        expect(found[0], code).to.contain("on the left side");
      }
    });
  }

  it("SELECT * in the subquery", () => {
    for (const list of ["*", "z~*", "f, z~*"]) {
      const found = issues(where(`( f, g ) IN ( SELECT ${list} FROM zother AS z )`));
      expect(found.length, list).to.equal(1);
      expect(found[0], list).to.contain("SELECT *");
    }
  });

  const unknown = [
    "( f, @nope ) IN ( ( 'A', 'B' ) )",
    "( f, g ) IN ( ( 'A', 'B' ), ( 'A', @nope ) )",
    "( f, g ) IN ( ( 'A', @( nope && 'B' ) ) )",
    "( f, g ) IN ( ( 'A', concat( 'A', @nope ) ) )",
    "( f, g ) IN ( SELECT f, h FROM zother WHERE h = @nope )",
    "( f, g ) IN ( SELECT f, nope FROM zother )",
    "( f, g ) = ( SELECT f, h FROM zother WHERE h = @nope )",
  ];
  for (const condition of unknown) {
    it("unknown name, " + condition, () => {
      for (const code of [where(condition), `DELETE FROM ztab WHERE ${condition}.`, `UPDATE ztab SET g = 'A' WHERE ${condition}.`]) {
        const found = issues(code);
        expect(found.length, code).to.be.greaterThan(0);
        expect(found.every(i => i.toLowerCase().includes("nope")), code + found.join()).to.equal(true);
      }
    });
  }

  it("unknown column on the left side, DELETE and UPDATE", () => {
    for (const code of ["DELETE FROM ztab", "UPDATE ztab SET g = 'A'"]) {
      for (const condition of ["( f, nope ) IN ( ( 'A', 'B' ) )", "( nope ) = 'A'"]) {
        expect(issues(`${code} WHERE ${condition}.`).join(), code + condition).to.contain("NOPE");
      }
    }
  });

  it("the names are read", () => {
    const condition = "( f, @x ) IN ( ( @x, 'A' ), ( 'B', @( x ) ) ) AND ( f, g ) IN ( SELECT f, h FROM zother WHERE f = @x )";
    for (const code of [where(condition), `DELETE FROM ztab WHERE ${condition}.`, `UPDATE ztab SET g = 'A' WHERE ${condition}.`]) {
      expect(reads(code, "x").size, code).to.equal(4);
    }
  });

  it("in CASE, HAVING, ON and behind UNION", () => {
    const list = (name: string) => `( f, g ) IN ( ( 'A', ${name} ) )`;
    const statements = (name: string) => [
      `SELECT CASE WHEN ${list(name)} THEN 'X' END AS x FROM ztab INTO TABLE @DATA(tab).`,
      `SELECT f, g FROM ztab GROUP BY f, g HAVING ${list(name)} INTO TABLE @DATA(tab).`,
      `SELECT a~f FROM ztab AS a INNER JOIN zother AS b ON ( a~f, b~h ) IN ( ( b~f, ${name} ) ) INTO TABLE @DATA(tab).`,
      `SELECT f FROM ztab UNION SELECT f FROM ztab WHERE ${list(name)} INTO TABLE @DATA(tab).`,
      `WITH +c AS ( SELECT f FROM ztab WHERE ${list(name)} ) SELECT f FROM +c INTO TABLE @DATA(tab).`,
    ];
    for (const code of statements("@x")) {
      expect(issues(code), code).to.deep.equal([]);
      expect(reads(code, "x").size, code).to.equal(1);
    }
    for (const code of statements("@nope")) {
      expect(issues(code).length, code).to.equal(1);
    }
  });

  it("a list puts SELECT in the strict mode", () => {
    const code = "DATA t TYPE STANDARD TABLE OF ztab-f WITH DEFAULT KEY.\nSELECT f FROM ztab INTO TABLE t WHERE ( f, g ) IN ( ( 'A', 'B' ) ).";
    expect(issues(code).join()).to.contain("must be escaped");
    expect(issues(code.replace("TABLE t WHERE", "TABLE @t WHERE"))).to.deep.equal([]);
  });
});
