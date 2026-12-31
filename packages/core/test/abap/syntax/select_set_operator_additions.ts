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

const one = "SELECT f FROM voided WHERE f = @f";
const cte = "WITH +a AS ( SELECT f FROM voided ) SELECT f FROM +a";

describe("syntax.ts, SELECT with a set operator and additions behind INTO", () => {

  const ok = [
    `${one} UNION ${one} INTO TABLE @t PRIVILEGED ACCESS CONNECTION (con) BYPASSING BUFFER`,
    `${one} EXCEPT ${one} INTO TABLE @t OPTIONS USING CLIENT @client CONNECTION (con)`,
    `${one} INTERSECT ( ${one} ) INTO TABLE @t CONNECTION (con) PACKAGE SIZE @( n + 1 ).\nENDSELECT`,
    `${one} UNION ${one} ORDER BY f INTO TABLE @t PACKAGE SIZE @n OPTIONS USING CLIENT @client.\nENDSELECT`,
    `${one} UNION ${one} INTO @f CONNECTION (con).\nENDSELECT`,
    `${one} UNION ${one} INTO TABLE @DATA(d) CONNECTION (con).\nCLEAR d`,
    `${one} UNION ${one} INTO @DATA(d) BYPASSING BUFFER.\nCLEAR d.\nENDSELECT`,
    `SELECT COUNT( * ) FROM voided UNION SELECT COUNT( * ) FROM voided INTO @n CONNECTION (con).\nENDSELECT`,
    `${cte} UNION ${one} INTO TABLE @t CONNECTION (con)`,
    `${cte} UNION ${one} INTO TABLE @t PACKAGE SIZE @n CONNECTION (con).\nENDWITH`,
  ];
  for (const select of ok) {
    it("no issue, " + select, () => {
      expect(run(select)).to.deep.equal([]);
    });
  }

  const unknown = [
    `${one} UNION ${one} INTO TABLE @t CONNECTION (nope)`,
    `${one} EXCEPT ${one} INTO TABLE @t PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION (nope)`,
    `${one} UNION ${one} INTO TABLE @t OPTIONS USING CLIENT @nope`,
    `${one} UNION ${one} INTO TABLE @t OPTIONS CONNECTION (nope)`,
    `${one} INTERSECT ${one} INTO TABLE @t PACKAGE SIZE @nope CONNECTION (con).\nENDSELECT`,
    `${one} UNION ${one} INTO TABLE @t PACKAGE SIZE @( nope + 1 ).\nENDSELECT`,
    `${one} UNION ${one} INTO @f CONNECTION (nope).\nENDSELECT`,
    `${cte} UNION ${one} INTO TABLE @t CONNECTION (nope)`,
    `${cte} UNION ${one} INTO TABLE @t PACKAGE SIZE @nope.\nENDWITH`,
  ];
  for (const select of unknown) {
    it("an unknown name is reported, " + select, () => {
      const issues = run(select);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.contain("nope");
    });
  }

});
