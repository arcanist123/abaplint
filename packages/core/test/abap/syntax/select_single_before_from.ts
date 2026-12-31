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

describe("syntax.ts, SELECT SINGLE with CONNECTION and BYPASSING BUFFER in front of FROM", () => {

  const selects = (name: string) => [
    `SELECT SINGLE f INTO f CONNECTION (${name}) FROM voided WHERE f = f`,
    `SELECT SINGLE f INTO f CONNECTION (${name}) BYPASSING BUFFER FROM voided WHERE f = f`,
    `SELECT SINGLE f INTO f BYPASSING BUFFER FROM voided CONNECTION (${name}) WHERE f = f`,
    `SELECT SINGLE f INTO @DATA(g) CONNECTION (${name}) FROM voided WHERE f = @f.\nCLEAR g`,
    `SELECT SINGLE f CONNECTION (${name}) FROM voided INTO f WHERE f = f`,
    `SELECT SINGLE * CONNECTION (${name}) FROM voided WHERE f = 'A'`,
  ];

  for (const select of [...selects("con"), "SELECT SINGLE f INTO f BYPASSING BUFFER FROM voided WHERE f = f"]) {
    it("no issue, " + select, () => {
      expect(run(select)).to.deep.equal([]);
    });
  }

  for (const select of selects("nope")) {
    it("an unknown name is reported, " + select, () => {
      const issues = run(select);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("nope");
    });
  }

  it("an unknown target is reported", () => {
    const issues = run("SELECT SINGLE f INTO nope CONNECTION (con) FROM voided WHERE f = f");
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.contain("nope");
  });

});
