import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {Program} from "../../../src/objects";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

const ztab = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>KEYFIELD</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <DATATYPE>INT4</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

const definitions = `REPORT zfoobar.
TYPES: BEGIN OF ty,
         a TYPE i,
         b TYPE i,
       END OF ty.
TABLES: ztab, *ztab.
DATA num TYPE i.
DATA wa TYPE ty.
DATA st TYPE STANDARD TABLE OF ty WITH HEADER LINE.
DATA so TYPE SORTED TABLE OF ty WITH UNIQUE KEY a WITH HEADER LINE.
DATA ha TYPE HASHED TABLE OF ty WITH UNIQUE KEY a WITH HEADER LINE.
DATA oc TYPE ty OCCURS 0 WITH HEADER LINE.
DATA: BEGIN OF bo OCCURS 0,
        a TYPE i,
      END OF bo.
DATA /foo/bar TYPE STANDARD TABLE OF ty WITH HEADER LINE.
DATA plain TYPE STANDARD TABLE OF ty.
RANGES ra FOR num.
SELECT-OPTIONS opt FOR num.

START-OF-SELECTION.
`;

/** the findings, and the references of the names in the last statement, the one that starts on the last row */
function run(code: string, errorNamespace = "."): {messages: string[], references: string[]} {
  const config = Config.getDefault().get();
  config.syntax.errorNamespace = errorNamespace;
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile("ztab.tabl.xml", ztab));
  reg.addFile(new MemoryFile("zfoobar.prog.abap", code));
  reg.parse();

  const program = reg.getObject("PROG", "ZFOOBAR") as Program;
  const result = new SyntaxLogic(reg, program).run();
  const row = code.split("\n").length;
  const references: string[] = [];
  const visit = (node: ISpaghettiScopeNode) => {
    for (const r of node.getData().references) {
      if (r.position.getStart().getRow() === row) {
        references.push(r.position.getName() + ": " + r.referenceType);
      }
    }
    node.getChildren().forEach(visit);
  };
  visit(result.spaghetti.getTop());

  for (const file of program.getABAPFiles()) {
    for (const statement of file.getStatements()) {
      expect(statement.get().constructor.name, statement.concatTokens()).to.not.equal("Unknown");
    }
  }
  return {messages: result.issues.map(i => i.getMessage()), references};
}

const inMethod = (statement: string) => `REPORT zfoobar.
DATA st TYPE STANDARD TABLE OF i WITH HEADER LINE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    ${statement}
  ENDMETHOD.
ENDCLASS.`;

describe("syntax, INSERT itab, the short form for an internal table with header line", () => {

  for (const name of ["st", "so", "oc", "bo", "ra", "opt", "/foo/bar"]) {
    it("ok, INSERT " + name, () => {
      const {messages, references} = run(definitions + "INSERT " + name + ".");
      expect(messages).to.deep.equal([]);
      expect(references).to.deep.equal([name + ": Read From", name + ": Write To"]);
    });
  }

  it("ok, chained", () => {
    const {messages, references} = run(definitions + "INSERT: st, oc.");
    expect(messages).to.deep.equal([]);
    expect(references).to.deep.equal(["st: Read From", "st: Write To", "oc: Read From", "oc: Write To"]);
  });

  it("ok, no finding and the same references outside of the error namespace", () => {
    const {messages, references} = run(definitions + "INSERT st.", "^ZZZ");
    expect(messages).to.deep.equal([]);
    expect(references).to.deep.equal(["st: Read From", "st: Write To"]);
  });

  it("ok, TABLES parameters and STATICS of a subroutine", () => {
    const abap = `REPORT zfoobar.
FORM foo TABLES p1 p2 STRUCTURE ztab.
  STATICS loc TYPE i OCCURS 0 WITH HEADER LINE.
  INSERT p1.
  INSERT p2.
  INSERT loc.
ENDFORM.`;
    expect(run(abap).messages).to.deep.equal([]);
  });

  it("ok, an internal table hides the database table of the same name", () => {
    const {messages, references} = run(`REPORT zfoobar.
DATA ztab TYPE STANDARD TABLE OF i WITH HEADER LINE.
INSERT ztab.`);
    expect(messages).to.deep.equal([]);
    expect(references).to.deep.equal(["ztab: Read From", "ztab: Write To"]);
  });

  it("ok, a local internal table hides the work area of TABLES", () => {
    const {messages, references} = run(`REPORT zfoobar.
TABLES ztab.
FORM foo.
  DATA ztab TYPE STANDARD TABLE OF i WITH HEADER LINE.
  INSERT ztab. ENDFORM.`);
    expect(messages).to.deep.equal([]);
    expect(references).to.deep.equal(["ztab: Read From", "ztab: Write To"]);
  });

  it("ok, a variable of a void type might be an internal table", () => {
    const {messages, references} = run(`REPORT zfoobar.
DATA tab TYPE void_type.
INSERT tab.`, "^ZZZ");
    expect(messages).to.deep.equal([]);
    expect(references).to.deep.equal(["tab: Read From", "tab: Write To"]);
  });

  it("ok, a database table with TABLES", () => {
    for (const name of ["ztab", "*ztab"]) {
      const {messages, references} = run(definitions + "INSERT " + name + ".");
      expect(messages).to.deep.equal([]);
      expect(references).to.deep.equal([name + ": Table"]);
    }
  });

  it("ok, a void database table with TABLES", () => {
    const {messages, references} = run(`REPORT zfoobar.
TABLES voidtab.
INSERT voidtab.`, "^ZZZ");
    expect(messages).to.deep.equal([]);
    expect(references).to.deep.equal(["voidtab: Table (Void)"]);
  });

  it("ok, INSERT INTO is always for a database table", () => {
    const {messages, references} = run(`REPORT zfoobar.
DATA ztab TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA row TYPE ztab.
INSERT INTO ztab VALUES row.`);
    expect(messages).to.deep.equal([]);
    expect(references).to.deep.equal(["row: Read From", "ztab: Table"]);
  });

  it("error, no header line", () => {
    const {messages, references} = run(definitions + "INSERT plain.");
    expect(messages).to.deep.equal(["Table does not have header line"]);
    expect(references).to.deep.equal([]);
  });

  it("error, an index operation on a hashed table", () => {
    expect(run(definitions + "INSERT ha.").messages).to.deep.equal(
      ["Implicit or explicit index operation on hashed table is not possible"]);
  });

  it("error, neither an internal table nor a database table", () => {
    for (const name of ["wa", "num", "nope"]) {
      expect(run(definitions + "INSERT " + name + ".").messages).to.deep.equal(
        [`Database table or view "${name}" not found`]);
    }
  });

  it("error, in a class", () => {
    expect(run(inMethod("INSERT st.")).messages).to.deep.equal(
      [`An explicit work area is necessary in the OO context. Use "INSERT wa INTO TABLE itab".`]);
    expect(run(inMethod("INSERT 2 INTO TABLE st.")).messages).to.deep.equal([]);
  });

});

describe("syntax, MODIFY dbtab, the short form for a database table with TABLES", () => {

  for (const statement of ["MODIFY ztab.", "MODIFY *ztab.", "MODIFY !ztab.", "MODIFY !ztab FROM ztab.", "MODIFY st.", "MODIFY !st."]) {
    it("ok, " + statement, () => {
      expect(run(definitions + statement).messages).to.deep.equal([]);
    });
  }

  for (const statement of ["MODIFY wa.", "MODIFY !wa.", "MODIFY num."]) {
    it("error, " + statement, () => {
      expect(run(definitions + statement).messages).to.deep.equal(["Not an internal table"]);
    });
  }

});

describe("syntax, MODIFY and DELETE, the name is a database table or an internal table", () => {

  const inForm = (declaration: string, statement: string) => `REPORT zfoobar.
TABLES ztab.
FORM foo.
  ${declaration}
  ${statement} ENDFORM.`;

  for (const keyword of ["MODIFY", "DELETE"]) {
    for (const [written, name] of [["ztab", "ztab"], ["*ztab", "*ztab"], ["!ztab", "ztab"], ["ZTAB", "ZTAB"]]) {
      it("the short form with TABLES, " + keyword + " " + written, () => {
        const {messages, references} = run(definitions + keyword + " " + written + ".");
        expect(messages).to.deep.equal([]);
        expect(references).to.deep.equal([name + ": Read From", name + ": Table"]);
      });
    }

    it("the short form, chained, " + keyword, () => {
      const {messages, references} = run(definitions + keyword + ": ztab, st.");
      expect(messages).to.deep.equal([]);
      expect(references).to.deep.equal(["ztab: Read From", "ztab: Table", "st: Write To"]);
    });

    it("the short form, a void database table, " + keyword, () => {
      const {messages, references} = run(`REPORT zfoobar.
TABLES voidtab.
${keyword} voidtab.`, "^ZZZ");
      expect(messages).to.deep.equal([]);
      expect(references).to.deep.equal(["voidtab: Read From", "voidtab: Table (Void)"]);
    });

    it("the short form, the work area of TABLES is hidden by a local variable, " + keyword, () => {
      for (const declaration of ["DATA ztab TYPE ztab.", "DATA ztab TYPE i."]) {
        const {messages, references} = run(inForm(declaration, keyword + " ztab."));
        expect(messages).to.deep.equal([]);
        expect(references).to.deep.equal(["ztab: Read From", "ztab: Table"]);
      }
    });

    it("FROM, with TABLES, " + keyword, () => {
      for (const from of ["ztab", "*ztab", "@ztab", "@( ztab )"]) {
        const {messages, references} = run(definitions + keyword + " ztab FROM " + from + ".");
        expect(messages).to.deep.equal([]);
        expect(references).to.have.members(["ztab: Table", (from === "*ztab" ? from : "ztab") + ": Read From"]);
      }
    });

    it("FROM, a void database table with TABLES, " + keyword, () => {
      const {messages, references} = run(`REPORT zfoobar.
TABLES voidtab.
${keyword} voidtab FROM voidtab.`, "^ZZZ");
      expect(messages).to.deep.equal([]);
      expect(references).to.have.members(["voidtab: Table (Void)", "voidtab: Read From"]);
    });

    it("FROM, a structure with the name of the table, and no variable with that name, " + keyword, () => {
      for (const name of ["ztab", "row"]) {
        for (const table of ["ztab", "!ztab"]) {
          const {messages, references} = run(`REPORT zfoobar.
DATA ${name} TYPE ztab.
${keyword} ${table} FROM ${name}.`);
          expect(messages).to.deep.equal([]);
          expect(references).to.have.members(["ztab: Table", name + ": Read From"]);
        }
      }
    });

    it("an internal table hides the database table, " + keyword, () => {
      const table = "DATA ztab TYPE STANDARD TABLE OF i WITH HEADER LINE.";
      for (const statement of [keyword + " ztab.", keyword + " ztab FROM 1."]) {
        const {messages, references} = run(inForm(table, statement));
        expect(messages).to.deep.equal([]);
        expect(references).to.deep.equal(["ztab: Write To"]);
      }
    });

    it("TABLES parameter with the name of the database table, " + keyword, () => {
      const {messages, references} = run(`REPORT zfoobar.
FORM foo TABLES ztab.
  ${keyword} ztab. ENDFORM.`);
      expect(messages).to.deep.equal([]);
      expect(references).to.deep.equal(["ztab: Write To"]);
    });

    it("a variable of a void type might be an internal table, " + keyword, () => {
      for (const statement of [keyword + " ztab.", keyword + " ztab FROM 1."]) {
        const {messages, references} = run(inForm("DATA ztab TYPE void_type.", statement), "^ZZZ");
        expect(messages).to.deep.equal([]);
        expect(references).to.deep.equal(["ztab: Write To"]);
      }
    });
  }

  for (const statement of ["MODIFY st.", "MODIFY st FROM wa.", "MODIFY st INDEX 1.", "DELETE st.", "DELETE st FROM 1.", "DELETE opt."]) {
    it("internal table, " + statement, () => {
      const {messages, references} = run(definitions + statement);
      expect(messages).to.deep.equal([]);
      expect(references).to.include(statement.split(/[ .]/)[1] + ": Write To");
      expect(references.filter(r => r.includes("Table"))).to.deep.equal([]);
    });
  }

  it("the work area is not long enough for the database table", () => {
    const short = "DATA: BEGIN OF short, a TYPE c LENGTH 1, END OF short.\n";
    for (const table of ["ztab", "!ztab"]) {
      for (const tables of ["", "TABLES ztab.\n"]) {
        expect(run("REPORT zfoobar.\n" + tables + short + "MODIFY " + table + " FROM short.").messages).to.deep.equal(
          [`The work area "short" is not long enough for table ZTAB`]);
      }
    }
  });

  it("a variable that is no structure, without TABLES", () => {
    expect(run(`REPORT zfoobar.
DATA ztab TYPE i.
MODIFY ztab.`).messages).to.deep.equal(["Not an internal table"]);
  });

});
