import {expect} from "chai";
import {check, GENERIC, inferred, inferredTypes} from "./_generic_parameter";

describe("syntax, EXACT #( ) for a parameter of a generic type, the type of #", () => {

  // the operand keeps its type
  const types: {[method: string]: {[operand: string]: string}} = {
    clike: {
      "c3": "c3", "'ab'": "c2", "n3": "n3", "d": "date", "t": "time", "s": "string", "`ab`": "string", "chl": "struct",
      "mix-a": "c3", "c4+1(2)": "c2", "chl+0(2)": "c2", "d(4)": "n4", "lcl=>func( 'a' )": "c3", "CONV c3( s )": "c3",
      "c3 && c3": "string", "|a|": "string", "to_upper( s )": "string", "LET y = c3 IN y": "c3",
    },
    csequence: {"c3": "c3", "s": "string"},
    xsequence: {"x2": "x2", "xs": "xstring", "x2 BIT-AND x2": "xstring"},
    numeric: {
      "i": "int4", "i8": "integer8", "i1": "int1", "p5": "p5/2", "f": "float", "d16": "decfloat16", "1": "int4",
      "head": "int4", "itab[ 1 ]": "int4", "ref->*": "int4", "mix-b": "int4", "LET y = i IN y": "int4",
      // lossless calculations
      "i + 1": "decfloat34", "- i": "decfloat34", "p5 * 2": "decfloat34", "d16 / 3": "decfloat34", "abs( i )": "decfloat34",
      "round( val = p5 dec = 1 )": "decfloat34", "LET y = i IN y + 1": "decfloat34",
    },
    decfloat: {"d16": "decfloat16", "d34": "decfloat34", "d16 + 1": "decfloat34"},
    pack: {"p5": "p5/2", "p16": "p16/3"},
    genc: {"c3": "c3", "'ab'": "c2"},
    genn: {"n3": "n3"},
    genx: {"x2": "x2"},
    simple: {"i": "int4", "c3": "c3", "chl": "struct", "s": "string", "head": "int4", "i + 1": "decfloat34"},
    any: {"i": "int4", "c3": "c3", "mix": "struct", "itab": "table", "en": "enum", "obj": "objectreference", "i + 1": "decfloat34"},
    data: {"i": "int4", "c3": "c3", "mix": "struct"},
    tab: {"itab": "table", "head[]": "table"},
  };

  for (const method of Object.keys(types)) {
    for (const operand of Object.keys(types[method])) {
      const expected = types[method][operand];
      it(`TYPE ${GENERIC[method]}, ${operand} is ${expected}`, () => {
        const code = `lcl=>${method}( EXACT #( ${operand} ) ).`;
        expect(check(code)).to.deep.equal([]);
        expect(inferred(code)).to.equal(expected);
      });
    }
  }

  const other: {name: string, code: string, types: string[]}[] = [
    {name: "a field symbol gives its own generic type", code: "lcl=>clike( EXACT #( <c> ) ).", types: ["cgeneric"]},
    {name: "the length is not known statically", code: "lcl=>clike( EXACT #( c4(i) ) ).", types: ["cgeneric"]},
    {name: "the length of a text symbol is not known", code: "lcl=>clike( EXACT #( 'abc'(001) ) ).", types: ["cgeneric"]},
    {name: "void operand", code: "lcl=>clike( EXACT #( cl_void=>foo ) ).", types: ["void"]},
    {name: "void operand of a calculation", code: "lcl=>numeric( EXACT #( i + cl_void=>foo ) ).", types: ["void"]},
    {name: "void operand behind LET", code: "lcl=>any( EXACT #( LET y = cl_void=>foo IN y ) ).", types: ["void"]},
    {name: "EXPORTING", code: "lcl=>clike( EXPORTING q = EXACT #( c4 ) ).", types: ["c4"]},
    {name: "named", code: "lcl=>clike( q = EXACT #( c4 ) ).", types: ["c4"]},
    {name: "CALL METHOD", code: "CALL METHOD lcl=>clike EXPORTING q = EXACT #( c4 ).", types: ["c4"]},
    {name: "functional", code: "s = lcl=>func( EXACT #( c4 ) ).", types: ["c4"]},
    {name: "NEW", code: "obj = NEW lcl( EXACT #( c4 ) ).", types: ["c4"]},
    {name: "CREATE OBJECT", code: "CREATE OBJECT obj EXPORTING q = EXACT #( c4 ).", types: ["c4"]},
    {name: "RAISE EXCEPTION TYPE", code: "RAISE EXCEPTION TYPE lcx EXPORTING q = EXACT #( i ).", types: ["int4"]},
    {name: "RAISE EXCEPTION NEW", code: "RAISE EXCEPTION NEW lcx( EXACT #( i ) ).", types: ["int4"]},
    {name: "first operand of a calculation", code: "lcl=>numeric( EXACT #( i ) + 1 ).", types: ["int4"]},
    {name: "first operand of &&", code: "lcl=>clike( EXACT #( c4 ) && 'a' ).", types: ["c4"]},
    // not changed
    {name: "a type is given", code: "lcl=>clike( EXACT #( CONV c3( c4 ) ) ).", types: ["c3"]},
    {name: "behind THEN", code: "lcl=>clike( COND #( WHEN i = 1 THEN c4 ELSE EXACT #( c3 ) ) ).", types: ["c4", "c4"]},
    {name: "complete type", code: "s = EXACT #( c4 ).", types: ["string"]},
    {name: "generic target", code: "<any> = EXACT #( c4 ).", types: ["any"]},
    {name: "no type", code: "DATA(y) = EXACT #( c4 ).", types: ["c4"]},
  ];

  for (const o of other) {
    it(`${o.name}, ${o.code}`, () => {
      expect(check(o.code)).to.deep.equal([]);
      expect(inferredTypes(o.code)).to.deep.equal(o.types);
    });
  }

  // reported before, and still
  const invalid = [
    "lcl=>numeric( EXACT #( strlen( s ) ) ).",
    "lcl=>numeric( EXACT #( i + f ) ).",
    "lcl=>numeric( EXACT #( x2 ) ).",
    "lcl=>numeric( EXACT #( mix ) ).",
    "lcl=>xsequence( EXACT #( i ) ).",
    "lcl=>clike( EXACT #( mix-nope ) ).",
  ];

  for (const code of invalid) {
    it(`error, ${code}`, () => {
      expect(check(code).length).to.equal(1);
    });
  }
});
