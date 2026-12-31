import {expect} from "chai";
import {getStatements} from "../_utils";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./syntax";

function run(select: string): string[] {
  const abap = `DATA f TYPE c LENGTH 1.
DATA t TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
DATA con TYPE c LENGTH 30.
DATA client TYPE c LENGTH 3.
DATA n TYPE i.
${select}.`;
  expect(getStatements(abap).some(s => s.get() instanceof Unknown)).to.equal(false);
  return runProgram(abap).map(i => i.getMessage());
}

const start = "SELECT f FROM voided WHERE f = @f";
const cte = "WITH +a AS ( SELECT f FROM voided ) SELECT f FROM +a";

describe("syntax.ts, SELECT with additions behind INTO", () => {

  const ok = [
    `${start} INTO TABLE @t CONNECTION (con) BYPASSING BUFFER`,
    `${start} INTO TABLE @t PRIVILEGED ACCESS UP TO @n ROWS CONNECTION (con)`,
    `${start} ORDER BY f INTO TABLE @t CONNECTION (con) OFFSET @n BYPASSING BUFFER UP TO @( n + 1 ) ROWS`,
    `${start} INTO TABLE @t UP TO @n ROWS OPTIONS USING CLIENT @client CONNECTION (con)`,
    `${start} INTO TABLE @t CONNECTION (con) PACKAGE SIZE @n.\nENDSELECT`,
    `${start} INTO TABLE @t PACKAGE SIZE @( n + 1 ) BYPASSING BUFFER.\nENDSELECT`,
    `${start} INTO @f CONNECTION (con) UP TO @n ROWS.\nENDSELECT`,
    `${start} INTO TABLE @DATA(d) CONNECTION (con) UP TO 5 ROWS.\nCLEAR d`,
    `SELECT COUNT( * ) FROM voided WHERE f = @f INTO @n CONNECTION (con) BYPASSING BUFFER`,
    `SELECT f FROM voided INTO TABLE t CONNECTION (con) PACKAGE SIZE n UP TO n ROWS WHERE f = f.\nENDSELECT`,
    `SELECT f INTO TABLE t CONNECTION (con) UP TO n ROWS FROM voided`,
    `${cte} INTO TABLE @t CONNECTION (con) UP TO @n ROWS`,
    `${cte} INTO TABLE @t PACKAGE SIZE @n CONNECTION (con).\nENDWITH`,
  ];
  for (const select of ok) {
    it("no issue, " + select, () => {
      expect(run(select)).to.deep.equal([]);
    });
  }

  const unknown = [
    `${start} INTO TABLE @t UP TO 5 ROWS CONNECTION (nope)`,
    `${start} INTO TABLE @t PRIVILEGED ACCESS CONNECTION (nope)`,
    `${start} INTO TABLE @t CONNECTION (con) UP TO @nope ROWS`,
    `${start} ORDER BY f INTO TABLE @t CONNECTION (con) OFFSET @nope`,
    `${start} ORDER BY f INTO TABLE @t OFFSET @( nope + 1 ) BYPASSING BUFFER`,
    `${start} INTO TABLE @t UP TO 5 ROWS OPTIONS USING CLIENT @nope`,
    `${start} INTO TABLE @t CONNECTION (con) PACKAGE SIZE @nope.\nENDSELECT`,
    `${start} INTO TABLE @t PACKAGE SIZE @nope.\nENDSELECT`,
    `${start} INTO @f CONNECTION (nope).\nENDSELECT`,
    `SELECT COUNT( * ) FROM voided WHERE f = @f INTO @n CONNECTION (nope)`,
    `SELECT f FROM voided INTO TABLE t BYPASSING BUFFER PACKAGE SIZE nope WHERE f = f.\nENDSELECT`,
    `SELECT f INTO TABLE t CONNECTION (nope) UP TO n ROWS FROM voided`,
    `${cte} INTO TABLE @t CONNECTION (nope)`,
    `${cte} INTO TABLE @t CONNECTION (con) PACKAGE SIZE @nope.\nENDWITH`,
  ];
  for (const select of unknown) {
    it("an unknown name is reported, " + select, () => {
      const issues = run(select);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("nope");
    });
  }

});
