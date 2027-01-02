import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {runProgram} from "./syntax";

function expectStructure(abap: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const object = reg.getFirstObject() as ABAPObject;
  expect(object.getABAPFiles()[0].getStructure(), "structure").to.not.equal(undefined);
}

// runProgram does not report a missing structure, so look for it first
function run(abap: string): string[] {
  expectStructure(abap);
  return runProgram(abap).map(i => i.getMessage());
}

const declarations = `
DATA point TYPE c LENGTH 12.
DATA msg TYPE string.
DATA prio TYPE i.
DATA lines TYPE STANDARD TABLE OF string WITH DEFAULT KEY.`;

const places: {name: string, code: (statement: string) => string}[] = [
  {name: "top level", code: s => s},
  {name: "event block", code: s => `INITIALIZATION.
  ${s}
TOP-OF-PAGE.
  ${s}`},
  {name: "FORM", code: s => `FORM run.
  ${s}
ENDFORM.`},
  {name: "MODULE", code: s => `MODULE run INPUT.
  ${s}
ENDMODULE.`},
  {name: "IF", code: s => `IF prio = 1.
  ${s}
ELSEIF prio = 2.
  ${s}
ELSE.
  ${s}
ENDIF.`},
  {name: "CASE", code: s => `CASE prio.
  WHEN 1.
    ${s}
  WHEN OTHERS.
    ${s}
ENDCASE.`},
  {name: "loops", code: s => `LOOP AT lines INTO msg.
  ${s}
ENDLOOP.
DO 2 TIMES.
  ${s}
ENDDO.
WHILE prio = 1.
  ${s}
ENDWHILE.`},
  {name: "TRY", code: s => `TRY.
    ${s}
  CATCH cx_root.
    ${s}
  CLEANUP.
    ${s}
ENDTRY.`},
  {name: "macro", code: s => `DEFINE _run.
  ${s}
END-OF-DEFINITION.
_run.`},
];

describe("syntax, INPUT and VERIFICATION-MESSAGE in programs", () => {
  for (const statement of ["INPUT.", "VERIFICATION-MESSAGE point msg PRIORITY prio."]) {
    for (const p of places) {
      it(statement + " " + p.name, () => {
        expect(run(declarations + "\n" + p.code(statement))).to.deep.equal([]);
      });
    }

    it(statement + " FUNCTION", () => {
      expectStructure(`FUNCTION run.
  ${statement}
ENDFUNCTION.`);
    });
  }

  it("VERIFICATION-MESSAGE in a method", () => {
    expect(run(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING point TYPE csequence msg TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    VERIFICATION-MESSAGE point msg.
  ENDMETHOD.
ENDCLASS.`)).to.deep.equal([]);
  });

  it("the code behind the statement is checked", () => {
    const issues = run("INPUT.\nunknown_name = 2.");
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.contain("unknown_name");
  });

  it("a variable with the name input", () => {
    expect(run(`
DATA input TYPE i.
INPUT.
input = 1.
input = input + 1.`)).to.deep.equal([]);
  });

  it("all additions of VERIFICATION-MESSAGE", () => {
    expect(run(declarations + `
VERIFICATION-MESSAGE point msg PRIORITY prio RESPONSIBLE sy-uname MAIL msg OBJECT 'PROG' sy-repid.`)).to.deep.equal([]);
  });

  for (const operands of [
    "unknown_name msg",
    "point unknown_name",
    "point msg PRIORITY unknown_name",
    "point msg RESPONSIBLE unknown_name",
    "point msg MAIL unknown_name",
    "point msg OBJECT unknown_name msg",
    "point msg OBJECT point unknown_name",
  ]) {
    it("unknown variable, " + operands, () => {
      const issues = run(declarations + "\nVERIFICATION-MESSAGE " + operands + ".");
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("unknown_name");
    });
  }
});
