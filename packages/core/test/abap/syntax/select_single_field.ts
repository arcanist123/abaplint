import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, SELECT list with one field at the end of the statement", () => {

  for (const field of ["@nope AS u", "@( nope ) AS u", "mandt, @nope AS u", "CASE WHEN mandt = @nope THEN 'A' END AS u"]) {
    it("unknown: " + field, () => {
      const issues = runProgram(`
TABLES t000.
SELECT FROM t000 FIELDS ${field}.
ENDSELECT.`).map(i => i.getMessage());
      expect(issues).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

  it("fine, COUNT( * )", () => {
    expect(runProgram("SELECT FROM t000 FIELDS COUNT( * ).").map(i => i.getMessage())).to.deep.equal([]);
  });

});
