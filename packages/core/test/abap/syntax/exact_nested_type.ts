import {expect} from "chai";
import {check, inferredTypes} from "./_generic_parameter";

describe("syntax, EXACT #( ) as the operand of EXACT, the type of #", () => {

  const types: {code: string, types: string[]}[] = [
    {code: "i = EXACT #( EXACT #( c4 ) ).", types: ["int4", "c4"]},
    {code: "i = EXACT #( EXACT #( i + 1 ) ).", types: ["int4", "decfloat34"]},
    {code: "p5 = EXACT #( EXACT #( abs( p5 ) ) ).", types: ["p5/2", "decfloat34"]},
    {code: "i = EXACT i( EXACT #( c4 ) ).", types: ["c4"]},
    {code: "i = EXACT #( EXACT i( c4 ) ).", types: ["int4"]},
    {code: "i = EXACT #( EXACT #( EXACT #( c4 ) ) ).", types: ["int4", "c4", "c4"]},
    {code: "i = EXACT #( LET y = 1 IN EXACT #( LET z = c4 IN z ) ).", types: ["int4", "c4"]},
    {code: "d = EXACT #( EXACT #( |20260101| ) ).", types: ["date", "string"]},
    {code: "d = EXACT #( EXACT #( d(4) && c4 ) ).", types: ["date", "string"]},
    {code: "x2 = EXACT #( EXACT #( x2 BIT-AND x5 ) ).", types: ["x2", "xstring"]},
    {code: "mix = EXACT #( EXACT #( mix ) ).", types: ["struct", "struct"]},
    {code: "i = EXACT #( EXACT #( head ) ).", types: ["int4", "int4"]},
    {code: "i = EXACT #( EXACT #( cl_void=>foo ) ).", types: ["int4", "void"]},
    {code: "DATA(y) = EXACT #( EXACT #( c4 ) ).", types: ["c4", "c4"]},
    {code: "<any> = EXACT #( EXACT #( i ) ).", types: ["any", "int4"]},
    {code: "i = COND #( WHEN i = 1 THEN EXACT #( EXACT #( c4 ) ) ).", types: ["int4", "int4", "c4"]},
    {code: "s = REDUCE #( INIT z = EXACT #( EXACT #( i ) ) FOR j = 1 UNTIL j > 3 NEXT z = z ).", types: ["string", "string", "int4"]},
    // parameters of a generic type
    {code: "lcl=>numeric( EXACT #( EXACT #( i ) ) ).", types: ["int4", "int4"]},
    {code: "lcl=>any( EXACT #( EXACT #( i + 1 ) ) ).", types: ["decfloat34", "decfloat34"]},
    {code: "lcl=>clike( EXACT #( EXACT #( EXACT #( c4 ) ) ) ).", types: ["c4", "c4", "c4"]},
    // refused before, type f is only forbidden in the lossless calculation itself
    {code: "f = EXACT #( EXACT #( i + 1 ) ).", types: ["float", "decfloat34"]},
    {code: "f = EXACT f( EXACT #( i + 1 ) ).", types: ["decfloat34"]},
    {code: "d(4) = EXACT #( EXACT #( n3 ) ).", types: ["date", "n3"]},
    // not changed, the operand takes the type of the target
    {code: "i = EXACT #( CONV #( c4 ) ).", types: ["int4", "int4"]},
    {code: "x2 = EXACT #( CONV #( i ) ).", types: ["x2", "x2"]},
    {code: "s = EXACT #( VALUE #( ) ).", types: ["string", "string"]},
    {code: "x2 = EXACT #( COND #( WHEN i = 1 THEN i ) ).", types: ["x2", "x2"]},
    {code: "s = EXACT #( SWITCH #( i WHEN 1 THEN i ELSE utc ) ).", types: ["string", "string"]},
    {code: "i = EXACT #( COND #( WHEN i = 1 THEN EXACT #( i + 1 ) ) ).", types: ["int4", "int4", "int4"]},
    {code: "i = EXACT #( EXACT #( CONV #( c4 ) ) ).", types: ["int4", "int4", "int4"]},
    {code: "obj = EXACT #( EXACT #( NEW #( |a| ) ) ).", types: ["objectreference", "objectreference", "objectreference"]},
  ];

  for (const t of types) {
    it(t.code, () => {
      expect(check(t.code)).to.deep.equal([]);
      expect(inferredTypes(t.code)).to.deep.equal(t.types);
    });
  }

  const invalid: {[code: string]: string} = {
    "x2 = EXACT #( EXACT #( i ) ).": "EXACT, i cannot be converted losslessly to x LENGTH 2",
    "x2 = EXACT #( EXACT #( EXACT #( i ) ) ).": "EXACT, i cannot be converted losslessly to x LENGTH 2",
    "d = EXACT #( EXACT #( t ) ).": "EXACT, t cannot be converted losslessly to d",
    "f = EXACT #( i + 1 ).": "EXACT, type f cannot be used in a lossless calculation, neither as operand nor as target",
    "f = EXACT #( EXACT #( f + 1 ) ).": "EXACT, type f cannot be used in a lossless calculation, neither as operand nor as target",
    "f = COND #( WHEN i = 1 THEN EXACT #( i + 1 ) ).":
      "EXACT, type f cannot be used in a lossless calculation, neither as operand nor as target",
  };

  for (const code of Object.keys(invalid)) {
    it("error, " + code, () => {
      expect(check(code)).to.deep.equal([invalid[code]]);
    });
  }
});
