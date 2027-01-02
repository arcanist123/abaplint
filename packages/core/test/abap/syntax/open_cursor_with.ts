import {expect} from "chai";
import {getStatements} from "../_utils";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./syntax";

const cte = "WITH +a AS ( SELECT f FROM voided )";

function run(query: string, cursor = "@cu"): string[] {
  const abap = `DATA cu TYPE cursor.
DATA query TYPE string.
DATA rows TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA con TYPE c LENGTH 30.
DATA client TYPE c LENGTH 3.
DATA n TYPE i.
DATA: BEGIN OF st, query TYPE string, END OF st.
OPEN CURSOR ${cursor} FOR ${query}.`;
  expect(getStatements(abap).some(s => s.get() instanceof Unknown)).to.equal(false);
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax.ts, OPEN CURSOR FOR WITH and FOR (query)", () => {

  const ok = [
    `${cte} SELECT f FROM +a`,
    `${cte}, +b( g ) AS ( SELECT f FROM +a UNION SELECT f FROM voided WHERE f = @con ) SELECT g FROM +b`,
    `WITH +a AS ( SELECT f FROM voided WHERE f IN ( SELECT f FROM voided2 WHERE g = @con ) ) SELECT f FROM +a`,
    `WITH +a AS ( SELECT (query) FROM (query) WHERE (rows) ) SELECT (query) FROM (query)`,
    `${cte} SELECT f FROM +a ORDER BY f UP TO @n ROWS OFFSET 5 OPTIONS BYPASSING BUFFER`,
    `${cte} SELECT f FROM +a WHERE f = 'A' PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER`,
    `${cte} SELECT f FROM +a WITH PRIVILEGED ACCESS WHERE f = 'A'`,
    `${cte} SELECT f FROM +a UNION SELECT f FROM voided ORDER BY f BYPASSING BUFFER`,
    `(query)`,
    `(rows)`,
    `(st-query)`,
    `('SELECT f FROM voided')`,
    `(query) UP TO 5 ROWS OPTIONS BYPASSING BUFFER`,
    `(query) UP TO @n ROWS OFFSET @( n + 1 ) OPTIONS USING CLIENT @client CONNECTION (con)`,
    `(query) PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (con)`,
  ];
  for (const query of ok) {
    it("no issue, " + query, () => {
      expect(run(query)).to.deep.equal([]);
    });
  }

  const unknown = [
    `WITH +a AS ( SELECT f FROM voided WHERE f = @nope ) SELECT f FROM +a`,
    `${cte}, +b AS ( SELECT f FROM +a WHERE f = @nope ) SELECT f FROM +b`,
    `WITH +a AS ( SELECT f FROM voided WHERE f IN ( SELECT f FROM voided2 WHERE g = @nope ) ) SELECT f FROM +a`,
    `WITH +a AS ( SELECT f FROM (nope) ) SELECT f FROM +a`,
    `${cte} SELECT f FROM +a CONNECTION (nope)`,
    `${cte} SELECT f FROM +a WHERE f = 'A' UP TO @nope ROWS BYPASSING BUFFER`,
    `(nope)`,
    `(st-nope)`,
    `(query) UP TO @nope ROWS`,
    `(query) OFFSET @nope`,
    `(query) OPTIONS USING CLIENT @nope`,
    `(query) OPTIONS CONNECTION (nope)`,
  ];
  for (const query of unknown) {
    it("an unknown name is reported, " + query, () => {
      const issues = run(query);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("nope");
    });
  }

  it("the position of the additions is checked behind the main query of WITH", () => {
    const issues = run(`${cte} SELECT f FROM +a OFFSET 5`);
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.contain("is not possible at this position");
  });

  for (const query of [`${cte} SELECT f FROM +a`, `(query)`]) {
    it("the cursor needs @, " + query, () => {
      const issues = run(query, "cu");
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain(`"@" is missing`);
    });
  }

  for (const query of [`SELECT f FROM voided`, `${cte} SELECT f FROM +a`, `(query)`]) {
    it("an inline declaration of the cursor, " + query, () => {
      const issues = run(`${query}.
FETCH NEXT CURSOR @cu2 INTO @con.
CLOSE CURSOR @cu2.
cu = cu2`, "@DATA(cu2)");
      expect(issues).to.deep.equal([]);
    });
  }

});
