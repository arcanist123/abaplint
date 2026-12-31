import {expect} from "chai";
import {getStatements} from "../_utils";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./syntax";

function run(select: string): string[] {
  const abap = `TABLES voided.
DATA f TYPE c LENGTH 1.
DATA con TYPE c LENGTH 30.
${select}.`;
  expect(getStatements(abap).some(s => s.get() instanceof Unknown)).to.equal(false);
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax.ts, SELECT SINGLE with CONNECTION and BYPASSING BUFFER behind FROM", () => {

  const selects = (both: string) => [
    `SELECT SINGLE f FROM voided ${both} INTO @f WHERE f = @f`,
    `SELECT SINGLE f FROM voided ${both} INTO @DATA(g) WHERE f = @f.\nCLEAR g`,
    `SELECT SINGLE f INTO f FROM voided ${both} WHERE f = f`,
    `SELECT SINGLE * FROM voided ${both} WHERE f = 'A'`,
  ];

  for (const both of ["CONNECTION (con) BYPASSING BUFFER", "BYPASSING BUFFER CONNECTION (con)"]) {
    for (const select of selects(both)) {
      it("no issue, " + select, () => {
        expect(run(select)).to.deep.equal([]);
      });
    }
  }

  for (const both of ["CONNECTION (nope) BYPASSING BUFFER", "BYPASSING BUFFER CONNECTION (nope)"]) {
    for (const select of selects(both)) {
      it("an unknown name is reported, " + select, () => {
        const issues = run(select);
        expect(issues.length).to.equal(1);
        expect(issues[0]).to.contain("nope");
      });
    }
  }

});
