import {expect} from "chai";
import {getStatements} from "../_utils";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./syntax";

const query = "SELECT f FROM voided";
const start = `${query} WHERE f = 'A'`;

function run(select: string, cursor = "@cu"): string[] {
  const abap = `DATA cu TYPE cursor.
DATA con TYPE c LENGTH 30.
DATA client TYPE c LENGTH 3.
DATA n TYPE i.
OPEN CURSOR ${cursor} FOR ${select}.`;
  expect(getStatements(abap).some(s => s.get() instanceof Unknown)).to.equal(false);
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax.ts, OPEN CURSOR with additions at the end", () => {

  const ok = [
    `${start} BYPASSING BUFFER`,
    `${start} CONNECTION (con) BYPASSING BUFFER`,
    `${start} PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con)`,
    `${start} PRIVILEGED ACCESS CONNECTION ('X') BYPASSING BUFFER`,
    `${start} CONNECTION default BYPASSING BUFFER`,
    `${start} ORDER BY f CONNECTION (con) UP TO @n ROWS BYPASSING BUFFER`,
    `${start} ORDER BY f UP TO @( n + 1 ) ROWS OFFSET @n OPTIONS USING CLIENT @client CONNECTION (con)`,
    `${start} OPTIONS USING CLIENT @client`,
    `${query} BYPASSING BUFFER CONNECTION (con)`,
    `${query} UP TO @n ROWS BYPASSING BUFFER`,
    `${query} UP TO @n ROWS WHERE f = 'A'`,
    `${query} BYPASSING BUFFER WHERE f = 'A'`,
    `${query} WITH PRIVILEGED ACCESS`,
    `${query} WITH PRIVILEGED ACCESS WHERE f = 'A' BYPASSING BUFFER`,
    `${query} WITH PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER`,
    `${query} WITH PRIVILEGED ACCESS WHERE f = 'A' UP TO 5 ROWS`,
    `${query} WITH PRIVILEGED ACCESS WHERE f = 'A' OPTIONS BYPASSING BUFFER`,
    `${query} USING CLIENT '000' WHERE f = 'A' PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER`,
    `SELECT f BYPASSING BUFFER FROM voided CONNECTION (con)`,
    `SELECT f UP TO 5 ROWS FROM voided BYPASSING BUFFER`,
    `SELECT (con) FROM (con) WHERE (con) ORDER BY (con) UP TO 5 ROWS BYPASSING BUFFER`,
    `SELECT COUNT( * ) FROM voided CONNECTION (con) BYPASSING BUFFER`,
    `SELECT FROM voided FIELDS f UP TO 5 ROWS BYPASSING BUFFER`,
    `${start} UNION ${query} CONNECTION (con) BYPASSING BUFFER`,
    `${start} UNION ${query} ORDER BY f PRIVILEGED ACCESS BYPASSING BUFFER`,
  ];
  for (const select of ok) {
    it("no issue, " + select, () => {
      expect(run(select)).to.deep.equal([]);
    });
  }

  const unknown = [
    `${start} CONNECTION (nope)`,
    `${start} BYPASSING BUFFER CONNECTION (nope)`,
    `${start} CONNECTION (nope) BYPASSING BUFFER`,
    `${start} UP TO @nope ROWS`,
    `${start} ORDER BY f OFFSET @( nope + 1 ) BYPASSING BUFFER`,
    `${start} OPTIONS USING CLIENT @nope`,
    `${start} UP TO 5 ROWS OPTIONS USING CLIENT @nope`,
    `${start} UNION ${query} CONNECTION (nope) BYPASSING BUFFER`,
  ];
  for (const select of unknown) {
    it("an unknown name is reported, " + select, () => {
      const issues = run(select);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("nope");
    });
  }

  const position = [
    // behind OPTIONS
    `${start} OPTIONS CONNECTION (con) BYPASSING BUFFER BYPASSING BUFFER`,
    `${start} ORDER BY f OPTIONS BYPASSING BUFFER UP TO 5 ROWS`,
    `${start} UNION ${query} OPTIONS CONNECTION (con) BYPASSING BUFFER`,
    // twice
    `${start} CONNECTION (con) CONNECTION (con)`,
    `${start} UNION ${query} CONNECTION (con) CONNECTION (con)`,
    // PRIVILEGED ACCESS is not the first one
    `${start} CONNECTION (con) PRIVILEGED ACCESS BYPASSING BUFFER`,
    // OPTIONS together with the obsolete additions
    `${start} CONNECTION (con) UP TO 5 ROWS OPTIONS BYPASSING BUFFER`,
    // in front of WHERE and at the end
    `${query} BYPASSING BUFFER WHERE f = 'A' BYPASSING BUFFER`,
    `${query} CONNECTION (con) WHERE f = 'A' BYPASSING BUFFER`,
    `${query} UP TO 5 ROWS WHERE f = 'A' BYPASSING BUFFER`,
    // in front of ORDER BY and at the end
    `${query} UP TO 5 ROWS ORDER BY f BYPASSING BUFFER`,
    `${query} BYPASSING BUFFER ORDER BY f UP TO 5 ROWS`,
    // OFFSET needs ORDER BY
    `${start} OFFSET 5`,
    // set operators
    `${start} UNION ${query} ORDER BY f UP TO 5 ROWS`,
    `${start} EXCEPT ${query} WHERE f = 'B' OFFSET 5 BYPASSING BUFFER`,
  ];
  for (const select of position) {
    it("not possible, " + select, () => {
      const issues = run(select);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("is not possible at this position");
    });
  }

  // without @ at the cursor the additions are only possible directly behind FROM
  const classic = [
    `${query} BYPASSING BUFFER`,
    `${query} CONNECTION (con) BYPASSING BUFFER`,
    `${query} CONNECTION (con) UP TO 5 ROWS BYPASSING BUFFER`,
    `${query} UP TO 5 ROWS WHERE f = 'A'`,
    `${query} WITH PRIVILEGED ACCESS`,
  ];
  for (const select of classic) {
    it("cursor without @, no issue, " + select, () => {
      expect(run(select, "cu")).to.deep.equal([]);
    });
  }

  const classicPosition = [
    `${start} BYPASSING BUFFER`,
    `${start} PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER`,
    `${start} UP TO 5 ROWS`,
    `${start} ORDER BY f UP TO 5 ROWS`,
    `${query} GROUP BY f BYPASSING BUFFER`,
    `${query} PRIVILEGED ACCESS BYPASSING BUFFER`,
    `${query} %_HINTS HDB 'X' BYPASSING BUFFER`,
    `SELECT FROM voided FIELDS f BYPASSING BUFFER`,
  ];
  for (const select of classicPosition) {
    it("cursor without @, not possible, " + select, () => {
      const issues = run(select, "cu");
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("is not possible at this position");
    });
  }

});
