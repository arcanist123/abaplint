import {expect} from "chai";
import {check, inferredTypes} from "./_generic_parameter";

describe("syntax, COND #( ) and SWITCH #( ) as the operand of EXACT, a calculated first result", () => {

  const invalid: {[code: string]: string} = {
    "i = EXACT #( COND #( WHEN i = 1 THEN i + 1 ) ).": "COND",
    "i = EXACT #( COND #( WHEN i = 1 THEN strlen( s ) ) ).": "COND",
    "i = EXACT #( SWITCH #( i WHEN 1 THEN i + 1 ) ).": "SWITCH",
    "i = EXACT i( COND #( WHEN i = 1 THEN i + 1 ) ).": "COND",
    "i = EXACT #( LET h = 1 IN COND #( WHEN i = 1 THEN h + 1 ) ).": "COND",
    "i = EXACT #( COND #( WHEN i = 1 THEN LET h = 1 IN h + 1 ) ).": "COND",
    "i = EXACT #( EXACT #( COND #( WHEN i = 1 THEN i + 1 ) ) ).": "COND",
    "i = EXACT #( COND #( WHEN i = 1 THEN i + 1 ) + 1 ).": "COND",
  };

  for (const code of Object.keys(invalid)) {
    it("error, " + code, () => {
      expect(check(code)).to.deep.equal([`No type can be derived for "${invalid[code]} #", its first result is calculated`]);
    });
  }

  it("LET is not visible behind the statement", () => {
    const issues = check("i = EXACT #( LET h = 1 IN COND #( WHEN i = 1 THEN h + 1 ) ). i = h.");
    expect(issues.length).to.equal(2);
    expect(issues[1]).to.contain("not found");
  });

  const valid: {[code: string]: string[]} = {
    "i = EXACT #( COND #( WHEN i = 1 THEN i ) ).": ["int4", "int4"],
    "i = EXACT #( COND #( WHEN i = 1 THEN c4 ELSE i + 1 ) ).": ["int4", "int4"],
    "i = EXACT #( COND #( WHEN i = 1 THEN CONV #( c4 ) ) ).": ["int4", "int4", "int4"],
    "i = EXACT #( COND i( WHEN i = 1 THEN i + 1 ) ).": ["int4"],
    "i = EXACT #( SWITCH #( i WHEN 1 THEN i ) ).": ["int4", "int4"],
    "x2 = EXACT #( COND #( WHEN i = 1 THEN x2 BIT-AND x2 ) ).": ["x2", "x2"],
    "i = CONV #( COND #( WHEN i = 1 THEN i + 1 ) ).": ["int4", "int4"],
    "i = COND #( WHEN i = 1 THEN i + 1 ).": ["int4"],
  };

  for (const code of Object.keys(valid)) {
    it(code, () => {
      expect(check(code)).to.deep.equal([]);
      expect(inferredTypes(code)).to.deep.equal(valid[code]);
    });
  }
});
