import {expect} from "chai";
import {runProgram} from "./syntax";

function run(select: string): string[] {
  return runProgram(`DATA f TYPE c LENGTH 1.\n${select}`).map(i => i.getMessage());
}

describe("syntax.ts, SELECT SINGLE with FOR UPDATE NOWAIT", () => {

  it("no loop is opened, and inline targets are declared", () => {
    expect(run(`SELECT SINGLE f FROM voided WHERE f = @f INTO @DATA(g) FOR UPDATE NOWAIT.
CLEAR g.
SELECT SINGLE FROM voided FIELDS f, h WHERE f = @f INTO (@f, @DATA(h)) FOR UPDATE.
CLEAR h.`)).to.deep.equal([]);
  });

  it("an unknown target is reported", () => {
    const issues = run("SELECT SINGLE f FROM voided WHERE f = @f INTO @nope FOR UPDATE NOWAIT.");
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.contain("nope");
  });

  it("an unknown host variable in the condition is reported", () => {
    const issues = run("SELECT SINGLE f FROM voided WHERE f = @nope INTO @f FOR UPDATE NOWAIT.");
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.contain("nope");
  });

});
