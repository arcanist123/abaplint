import {expect} from "chai";
import {runProgram} from "./syntax";

function run(additions: string): string[] {
  return runProgram(`DATA f TYPE c LENGTH 1.
DATA con TYPE c LENGTH 30.
DATA client TYPE c LENGTH 3.
DATA range TYPE RANGE OF voided.
SELECT SINGLE f FROM voided ${additions}.`).map(i => i.getMessage());
}

describe("syntax.ts, SELECT SINGLE with additions behind INTO", () => {

  const ok = [
    "WHERE f = @f INTO @f CONNECTION (con) BYPASSING BUFFER",
    "WHERE f = @f INTO @f PRIVILEGED ACCESS CONNECTION (con)",
    "INTO @f CONNECTION (con) BYPASSING BUFFER",
    "WHERE f = @f INTO @f OPTIONS USING CLIENT @client",
    "WHERE f = @f INTO @f OPTIONS USING CLIENT '000' CONNECTION (con)",
    "WHERE f = @f INTO @f OPTIONS USING CLIENTS IN @range",
    "WHERE f = @f INTO @f OPTIONS USING CLIENTS IN T000",
    "USING CLIENT @client WHERE f = @f INTO @f",
    "WHERE f = @f INTO @DATA(g) BYPASSING BUFFER.\nCLEAR g",
  ];
  for (const additions of ok) {
    it("no issue, " + additions, () => {
      expect(run(additions)).to.deep.equal([]);
    });
  }

  const unknown = [
    "WHERE f = @f INTO @f CONNECTION (nope) BYPASSING BUFFER",
    "WHERE f = @f INTO @f PRIVILEGED ACCESS CONNECTION (nope)",
    "INTO @f CONNECTION (nope) BYPASSING BUFFER",
    "WHERE f = @f INTO @f OPTIONS USING CLIENT @nope",
    "WHERE f = @f INTO @f OPTIONS USING CLIENT @client CONNECTION (nope)",
    "WHERE f = @f INTO @f OPTIONS USING CLIENTS IN @nope",
    "USING CLIENT @nope WHERE f = @f INTO @f",
    "WHERE f = @f INTO @nope BYPASSING BUFFER",
  ];
  for (const additions of unknown) {
    it("an unknown name is reported, " + additions, () => {
      const issues = run(additions);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("nope");
    });
  }

});
