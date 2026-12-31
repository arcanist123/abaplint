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
  const abap = `REPORT zfoo.
TABLES ztab.
DATA n TYPE i.
DATA k TYPE c LENGTH 10.
DATA client TYPE c LENGTH 3.
DATA name TYPE string.
DATA itab TYPE STANDARD TABLE OF ztab WITH DEFAULT KEY.
${code}`;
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

// the subquery, and the names that are read in it
const valid: [string, string[]][] = [
  ["( ( # ) )", []],
  ["( ( # ) UNION ( # ) )", []],
  ["( ( # UNION # ) EXCEPT # )", []],
  ["( # ORDER BY h )", []],
  ["( # ORDER BY h UP TO @n ROWS )", ["n"]],
  ["( ( # ORDER BY h UP TO 1 ROWS OFFSET @n ) )", ["n"]],
  ["( ( # WHERE h = @k ) )", ["k"]],
  ["( ( # ) UNION # WHERE h = @k )", ["k"]],
  ["( ( SELECT f, @k AS x FROM zother ) )", ["k"]],
  ["( ( # ) UNION SELECT f, @k AS h FROM zother )", ["k"]],
  ["( ( SELECT FROM zother FIELDS f, h WHERE h = 'A' GROUP BY f, h ) )", []],
  ["( ( SELECT a~f, b~h FROM zother AS a INNER JOIN zother AS b ON a~f = b~f WHERE a~h = b~h ) )", []],
  ["( ( SELECT f AS x FROM zother ORDER BY x ) )", []],
  ["( ( SELECT f, g FROM @itab AS i ) )", []],
  ["( ( SELECT f FROM (name) WHERE (name) ) )", ["name"]],
  ["( ( # WHERE EXISTS ( SELECT f FROM zother AS o WHERE f = zother~f ) ) )", []],
  ["( ( # USING CLIENT @client ) )", ["client"]],
  ["( ( # ) OPTIONS USING CLIENT @client )", ["client"]],
  ["( ( # ) ) OPTIONS USING CLIENT @client", ["client"]],
];

const invalid = [
  "( # ORDER BY h UP TO @nope ROWS )",
  "( ( # ORDER BY h UP TO 1 ROWS OFFSET @nope ) )",
  "( ( # WHERE h = @nope ) )",
  "( ( # ) UNION # WHERE h = @nope )",
  "( ( SELECT f, @nope AS x FROM zother ) )",
  "( ( # ) UNION SELECT f, @nope AS h FROM zother )",
  "( ( SELECT nope FROM zother ) )",
  "( ( # ) UNION SELECT f, nope FROM zother )",
  "( ( # ) UNION ( SELECT f, h FROM znope ) )",
  "( ( SELECT f FROM (nope) ) )",
  "( ( # WHERE (nope) ) )",
  "( ( # ORDER BY (nope) ) )",
  "( ( # USING CLIENT @nope ) )",
  "( ( # ) OPTIONS USING CLIENT @nope )",
];

describe("syntax.ts, INSERT and MODIFY FROM subquery", () => {

  for (const keyword of ["INSERT", "MODIFY"]) {
    for (const [subquery, names] of valid) {
      const statement = `${keyword} ztab FROM ${subquery}.`;
      it(statement, () => {
        expect(issues(statement)).to.deep.equal([]);
        for (const name of names) {
          expect(reads(statement, name).size, name).to.be.greaterThan(0);
        }
      });
    }

    for (const subquery of invalid) {
      const statement = `${keyword} ztab FROM ${subquery}.`;
      it(statement + " is an error", () => {
        const messages = issues(statement);
        expect(messages.length).to.be.greaterThan(0);
        expect(messages.join().toLowerCase()).to.contain("nope");
      });
    }

    it(`${keyword}, the target`, () => {
      expect(issues(`${keyword} (name) FROM ( ( # ) ).`)).to.deep.equal([]);
      expect(reads(`${keyword} (name) FROM ( ( # ) ).`, "name").size).to.equal(1);
      expect(issues(`${keyword} (nope) FROM ( ( # ) ).`).length).to.equal(1);
      expect(issues(`${keyword} znotab FROM ( ( # ) ).`).length).to.equal(1);
    });
  }

});
