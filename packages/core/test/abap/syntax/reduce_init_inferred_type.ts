import {expect} from "chai";
import {check, inferredTypes} from "./_generic_parameter";

const loop = (init: string, next: string) => `#( INIT ${init} FOR j = 1 UNTIL j > 3 NEXT ${next} )`;
/** a further variable behind INIT, the type of the REDUCE is string */
const further = (source: string, next = "y = y") => `s = REDUCE ${loop("z = `` y = " + source, "z = z " + next)}.`;
/** the first variable behind INIT, the type of the REDUCE is string */
const first = (source: string) => `s = REDUCE ${loop("z = " + source, "z = z")}.`;

describe("syntax, variables behind INIT of REDUCE, the type of # in their values", () => {

  // the types of all # of the statement, the first one is the # of the REDUCE
  const statements: {[code: string]: string[]} = {
    // only the first variable determines the result, the others take the type of their own value, as behind LET
    [further("COND #( WHEN i = 1 THEN i )", "y = y + 1")]: ["string", "int4"],
    [further("SWITCH #( i WHEN 1 THEN i )", "y = y + 1")]: ["string", "int4"],
    [further("COND #( WHEN i = 1 THEN i ELSE CONV #( s ) )")]: ["string", "int4", "int4"],
    [further("COND #( LET k = c3 IN WHEN i = 1 THEN k )")]: ["string", "c3"],
    [further("EXACT #( i )")]: ["string", "int4"],
    [further("REF #( i )", "y = REF #( i )")]: ["string", "datareference", "datareference"],
    [further("VALUE #( BASE itab ( 1 ) )", "y = VALUE #( BASE y ( 2 ) )")]: ["string", "table", "table"],
    [further("VALUE #( itab[ 1 ] OPTIONAL )")]: ["string", "int4"],
    [further(`REDUCE ${loop("k = i", "k = k")}`)]: ["string", "int4"],
    [further("CONV i( c3 ) x = COND #( WHEN i = 1 THEN c3 )", "y = y x = x")]: ["string", "c3"],
    "s = REDUCE #( LET k = i IN INIT z = `` y = COND #( WHEN k = 1 THEN k ) FOR w IN itab NEXT z = z y = y + w ).": ["string", "int4"],
    "s = REDUCE #( INIT z TYPE string y = COND #( WHEN i = 1 THEN i ) FOR w IN itab NEXT z = z y = y + w ).": ["string", "int4"],
    "s = REDUCE string( INIT z = `` y = COND #( WHEN i = 1 THEN i ) FOR w IN itab NEXT z = z y = y + w ).": ["int4"],
    "s = REDUCE #( INIT z = `` y = COND #( WHEN i = 1 THEN mix ) FOR w IN itab NEXT z = |{ y-b }| y = y ).": ["string", "struct"],
    "DATA(v) = REDUCE #( INIT z = i y = COND #( WHEN i = 1 THEN c3 ) FOR w IN itab NEXT z = z + w y = y ).": ["int4", "c3"],
    "lcl=>clike( REDUCE #( INIT z = c3 y = COND #( WHEN i = 1 THEN i ) FOR w IN itab NEXT z = z y = y + w ) ).": ["c3", "int4"],

    // the first variable takes the type of the REDUCE
    [first("COND #( WHEN i = 1 THEN i )")]: ["string", "string"],
    [first("COND #( WHEN i = 1 THEN i + 1 )")]: ["string", "string"],
    [first("COND #( WHEN i = 1 THEN VALUE #( ) ELSE i )")]: ["string", "string", "string"],
    [first("SWITCH #( i WHEN 1 THEN i )")]: ["string", "string"],
    [first("VALUE #( )")]: ["string", "string"],
    [first("CONV #( i )")]: ["string", "string"],
    [first("EXACT #( i )")]: ["string", "string"],
    [first(`REDUCE ${loop("k = i", "k = k")}`)]: ["string", "string"],
    "s = REDUCE string( INIT z = COND #( WHEN i = 1 THEN i ) FOR w IN itab NEXT z = z && w ).": ["string"],
    "lcl=>clike( REDUCE #( INIT z = COND #( WHEN i = 1 THEN c3 ) FOR w IN itab NEXT z = z ) ).": ["string", "string"],
    "lcl=>clike( REDUCE #( INIT z = COND #( WHEN i = 1 THEN i + 1 ) FOR w IN itab NEXT z = z ) ).": ["string", "string"],
    "lcl=>pack( REDUCE #( INIT z = SWITCH #( i WHEN 1 THEN i ) FOR w IN itab NEXT z = z + w ) ).": ["p8/0", "p8/0"],
  };
  for (const code of Object.keys(statements)) {
    it(code, () => {
      expect(check(code)).to.deep.equal([]);
      expect(inferredTypes(code)).to.deep.equal(statements[code]);
    });
  }

  // without a type of its own, the value of a further variable is an error, and every error is reported once
  const errors: {[code: string]: string[]} = {
    [further("VALUE #( )")]: ["No type can be derived for \"VALUE #\""],
    [further("CONV #( i )")]: ["No type can be derived for \"CONV #\""],
    [further("CORRESPONDING #( mix )")]: ["No type can be derived for \"CORRESPONDING #\""],
    [further("COND #( WHEN i = 1 THEN CONV #( i ) )")]: ["No type can be derived for \"COND #\""],
    [further("COND #( WHEN i = 1 THEN i + 1 )")]: ["No type can be derived for \"COND #\", its first result is calculated"],
    [further("nope")]: ["\"nope\" not found, findTop"],
    [first("nope")]: ["\"nope\" not found, findTop"],
    [first("( i )")]: ["Parentheses are only allowed around a calculation here"],
  };
  for (const code of Object.keys(errors)) {
    it("error, " + code, () => {
      expect(check(code)).to.deep.equal(errors[code]);
    });
  }

});
