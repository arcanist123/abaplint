import {expect} from "chai";
import {runProgram} from "./syntax";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";

const setup = `
TYPES: BEGIN OF ty,
         a TYPE i,
         b TYPE i,
       END OF ty.
INTERFACE lif.
  TYPES ti TYPE SORTED TABLE OF ty WITH UNIQUE KEY a.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    TYPES tc TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
    CLASS-DATA gt TYPE tc.
    DATA it TYPE tc.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
TYPES tt TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES hashed TYPE HASHED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES sorted_generic TYPE SORTED TABLE OF ty.
TYPES: BEGIN OF struc,
         t TYPE tt,
       END OF struc.
TYPES: value TYPE tt, with TYPE tt, header TYPE tt, /abc/tt TYPE tt.
DATA: itab TYPE tt, hash TYPE hashed, ds TYPE struc, ref TYPE REF TO lcl.
DATA itabh TYPE tt WITH HEADER LINE.
CONSTANTS k TYPE i VALUE 5.
`;

function run(abap: string): string[] {
  const code = setup + abap;
  // a parser error is not an issue of the syntax check
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
  const [file] = (reg.getFirstObject() as ABAPObject).getABAPFiles();
  if (file.getStatements().some(s => s.get() instanceof Unknown)) {
    return ["parser error"];
  }
  return runProgram(code).map(i => i.getMessage());
}

const orders = ["WITH HEADER LINE VALUE IS INITIAL", "VALUE IS INITIAL WITH HEADER LINE"];

const types = [
  "TYPE tt",
  "TYPE hashed",
  "TYPE lcl=>tc",
  "TYPE lcl=>lif~ti",
  "TYPE lif=>ti",
  "TYPE ref->tc",
  "TYPE struc-t",
  "TYPE value",
  "TYPE with",
  "TYPE header",
  "TYPE /abc/tt",
  "LIKE itab",
  "LIKE itab[]",
  "LIKE itabh[]",
  "LIKE hash",
  "LIKE ds-t",
  "LIKE lcl=>gt",
  "LIKE ref->it",
];

describe("syntax, WITH HEADER LINE and VALUE IS INITIAL behind a table type", () => {
  for (const order of orders) {
    for (const type of types) {
      it(`ok, the table has a header line: ${type} ${order}`, () => {
        for (const keyword of ["DATA", "STATICS"]) {
          expect(run(`FORM foo.
  ${keyword} x ${type} ${order}.
  x-a = 1.
  CLEAR x[].
  INSERT TABLE x.
  LOOP AT x.
  ENDLOOP.
ENDFORM.`), keyword).to.deep.equal([]);
        }
      });
    }

    it("ok, chained: " + order, () => {
      expect(run(`DATA: x TYPE tt ${order}, y LIKE itab ${order}, z TYPE tt VALUE IS INITIAL.
APPEND x.
APPEND y.
APPEND x TO z.`)).to.deep.equal([]);
    });

    it("the table kind and the keys are kept: " + order, () => {
      for (const type of ["TYPE hashed", "LIKE hash"]) {
        const code = (statement: string) => `DATA x ${type} ${order}.\n${statement}`;
        expect(run(code("LOOP AT x TRANSPORTING NO FIELDS USING KEY k WHERE b = 1.\nENDLOOP."))).to.deep.equal([]);
        expect(run(code("READ TABLE x INDEX 1.")).length).to.equal(1);
      }
    });

    it("error, no internal table or a generic type: " + order, () => {
      for (const type of ["i", "ty"]) {
        expect(run(`DATA x TYPE ${type} ${order}.`)).to.deep.equal(["WITH HEADER LINE can only be used with internal table"]);
      }
      expect(run(`DATA x TYPE sorted_generic ${order}.`)).to.deep.equal(["DATA definition cannot be generic, x"]);
    });

    it("error, other statements: " + order, () => {
      expect(run(`CONSTANTS x TYPE tt ${order}.`)).to.deep.equal(["CONSTANTS cannot have a header line, x"]);
      expect(run(`CONSTANTS x LIKE itab ${order}.`)).to.deep.equal(["CONSTANTS cannot have a header line, x"]);
      expect(run(`TYPES x TYPE tt ${order}.`)).to.deep.equal(["VALUE is not possible in TYPES"]);
      expect(run(`FIELD-SYMBOLS <x> TYPE tt ${order}.`)).to.deep.equal(["VALUE is not possible in FIELD-SYMBOLS"]);
    });
  }

  for (const code of [
    "TYPE tt WITH HEADER LINE VALUE IS INITIAL VALUE IS INITIAL",
    "TYPE tt VALUE IS INITIAL WITH HEADER LINE VALUE IS INITIAL",
    "TYPE tt WITH HEADER LINE WITH HEADER LINE",
    "TYPE tt WITH HEADER LINE VALUE 5",
    "TYPE tt WITH HEADER LINE VALUE k",
    "TYPE tt VALUE 5 WITH HEADER LINE",
    "TYPE tt WITH HEADER LINE INITIAL SIZE 5",
    "TYPE tt WITH HEADER LINE LENGTH 5",
    "TYPE i OCCURS 0 WITH HEADER LINE VALUE IS INITIAL",
    "TYPE i OCCURS 0 VALUE IS INITIAL WITH HEADER LINE",
    "TYPE i VALUE IS INITIAL OCCURS 0 WITH HEADER LINE",
  ]) {
    it("error, does not parse: " + code, () => {
      expect(run(`DATA x ${code}.`)).to.deep.equal(["parser error"]);
    });
  }

  it("ok, without a header line the type is a table as before", () => {
    expect(run("DATA x TYPE tt VALUE IS INITIAL.\nAPPEND LINES OF itab TO x.")).to.deep.equal([]);
    expect(run("DATA x TYPE tt VALUE IS INITIAL.\nx-a = 1.").length).to.equal(1);
  });
});
