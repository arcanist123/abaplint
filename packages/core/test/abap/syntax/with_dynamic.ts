import {expect} from "chai";
import {runProgram} from "./syntax";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_row,
         field TYPE c LENGTH 1,
       END OF ty_row.
DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA row TYPE ty_row.
DATA query TYPE string.
DATA lines TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA int TYPE i.
${statement}`;
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax.ts, the dynamic form of WITH", () => {

  const valid = [
    "WITH (query) INTO TABLE @tab.",
    "WITH (lines) INTO TABLE @tab.",
    "WITH ('SELECT * FROM ztab') INTO TABLE @tab.",
    "WITH (query) APPENDING TABLE @tab UP TO @int ROWS OFFSET @int.",
    "WITH (query) INTO @row.\n  IF int = 2.\n    EXIT.\n  ENDIF.\n  CONTINUE.\nENDWITH.",
    "WITH (query) INTO TABLE @tab PACKAGE SIZE @int.\nENDWITH.",
    "DO 2 TIMES.\n  WITH (query) INTO @row.\n    WITH (query) INTO TABLE @tab.\n  ENDWITH.\nENDDO.",
  ];
  for (const statement of valid) {
    it("ok, " + statement.replace(/\s+/g, " "), () => {
      expect(run(statement)).to.deep.equal([]);
    });
  }

  const unknown = [
    "WITH (nope) INTO TABLE @tab.",
    "WITH (query) INTO TABLE @nope.",
    "WITH (query) INTO @nope.\nENDWITH.",
    "WITH (query) INTO (@int, @nope).\nENDWITH.",
    "WITH (query) INTO TABLE @tab UP TO @nope ROWS.",
    "WITH (query) INTO TABLE @tab OFFSET @nope.",
    "WITH (query) INTO TABLE @tab PACKAGE SIZE @nope.\nENDWITH.",
    "WITH (query) INTO TABLE @tab OPTIONS USING CLIENT @nope.",
  ];
  for (const statement of unknown) {
    it("unknown variable, " + statement.replace(/\s+/g, " "), () => {
      const issues = run(statement);
      expect(issues.length).to.equal(1);
      expect(issues[0].toLowerCase()).to.contain("nope");
    });
  }

  it("the query is a number", () => {
    const issues = run("WITH (int) INTO TABLE @tab.");
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.contain("cannot hold a query");
  });

  it("inline declaration, one finding, none where the variable is used", () => {
    const issues = run("WITH (query) INTO TABLE @DATA(result).\nWRITE lines( result ).");
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.contain("inline declaration not possible");
  });

});
