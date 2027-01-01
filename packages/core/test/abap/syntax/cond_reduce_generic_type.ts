import {expect} from "chai";
import {check, GENERIC, inferred, inferredTypes} from "./_generic_parameter";

const cond = (result: string) => `COND #( WHEN i = 1 THEN ${result} )`;
const swit = (result: string) => `SWITCH #( i WHEN 1 THEN ${result} )`;
const reduce = (init: string) => `REDUCE #( INIT z ${init} FOR j = 1 UNTIL j > 3 NEXT z = z )`;

type Types = {[method: string]: {[operand: string]: string}};

describe("syntax, COND #( ), SWITCH #( ) and REDUCE #( ) for a parameter of a generic type, the type of #", () => {

  // the first result, or the value of the first declaration behind INIT, keeps its type if it matches the generic type
  const types: Types = {
    clike: {
      "c3": "c3", "'ab'": "c2", "n3": "n3", "d": "date", "t": "time", "s": "string", "chl": "struct", "mix-a": "c3",
      "c4+1(2)": "c2", "chl+0(2)": "c2", "lcl=>func( 'a' )": "c3", "CONV c3( s )": "c3", "c3 && c3": "string", "|a|": "string",
      "i": "string", "p5": "string", "f": "string", "x2": "string", "xs": "string", "utc": "string", "en": "string",
      "x2 BIT-AND x2": "string", "<c>": "string", "c4(i)": "string", "VALUE #( )": "string", "CONV #( c3 )": "string",
    },
    csequence: {"c3": "c3", "s": "string", "n3": "string", "d": "string", "t": "string", "chl": "string", "i": "string"},
    xsequence: {"x2": "x2", "xs": "xstring", "x5+1(2)": "x2", "c3": "xstring", "i": "xstring", "x2 BIT-AND x2": "xstring"},
    numeric: {
      "i": "int4", "i8": "integer8", "i1": "int1", "p5": "p5/2", "f": "float", "d16": "decfloat16", "d34": "decfloat34", "1": "int4",
      "head": "int4", "itab[ 1 ]": "int4", "ref->*": "int4", "mix-b": "int4",
      "c3": "decfloat34", "'1'": "decfloat34", "n3": "decfloat34", "d": "decfloat34", "s": "decfloat34", "x2": "decfloat34",
      "CONV #( i )": "decfloat34",
    },
    decfloat: {"d16": "decfloat16", "d34": "decfloat34", "i": "decfloat34", "f": "decfloat34", "p5": "decfloat34", "c3": "decfloat34"},
    pack: {"p5": "p5/2", "p16": "p16/3", "i": "p8/0", "f": "p8/0", "d34": "p8/0", "c16": "p8/0", "s": "p8/0", "CONV #( s )": "p8/0"},
    genc: {"c3": "c3", "'ab'": "c2", "c4+1(2)": "c2"},
    genn: {"n3": "n3"},
    genx: {"x2": "x2"},
    simple: {"i": "int4", "c3": "c3", "chl": "struct", "s": "string", "head": "int4", "x2 BIT-AND x2": "xstring"},
    any: {"i": "int4", "c3": "c3", "mix": "struct", "itab": "table", "head": "int4", "obj": "objectreference", "c4+1(2)": "c2"},
    data: {"i": "int4", "c3": "c3", "mix": "struct", "itab": "table"},
    tab: {"itab": "table", "head[]": "table"},
  };

  const only: {name: string, build: (operand: string) => string, types: Types}[] = [
    {name: "COND", build: cond, types: {
      clike: {"xsdbool( i = 1 )": "string", "<any>": "string", "THROW lcx( 1 ) ELSE c3": "string", "LET y = c3 IN y": "c3"},
      numeric: {"LET y = i IN y": "int4", "LET y = c3 IN y": "decfloat34", "THROW lcx( 1 ) ELSE i": "decfloat34"},
      any: {"LET y = i IN y": "int4", "xsdbool( i = 1 )": "string"},
    }},
    {name: "SWITCH", build: swit, types: {
      clike: {"xsdbool( i = 1 )": "string", "<any>": "string", "LET y = c3 IN y": "c3"},
      numeric: {"LET y = i IN y": "int4", "LET y = c3 IN y": "decfloat34"},
    }},
    // the variable has the type of xsdbool( ), and the type of a calculation does not count as known
    {name: "REDUCE", build: operand => reduce("= " + operand), types: {
      clike: {"xsdbool( i = 1 )": "c1", "i + 1": "string"},
      numeric: {"i + 1": "decfloat34", "strlen( s )": "decfloat34"},
    }},
    {name: "REDUCE", build: type => reduce("TYPE " + type), types: {
      clike: {"c3": "c3", "string": "string", "i": "string", "p5": "string"},
      numeric: {"i": "int4", "p5": "p5/2", "c3": "decfloat34"},
      pack: {"p5": "p5/2", "i": "p8/0"},
      any: {"i": "int4", "mix": "struct"},
    }},
  ];

  for (const o of [...only, ...only.slice(0, 3).map(e => ({...e, types}))]) {
    for (const method of Object.keys(o.types)) {
      for (const operand of Object.keys(o.types[method])) {
        const code = `lcl=>${method}( ${o.build(operand)} ).`;
        it(`${o.name}, TYPE ${GENERIC[method]}, ${code}`, () => {
          expect(check(code)).to.deep.equal([]);
          expect(inferred(code)).to.equal(o.types[method][operand]);
        });
      }
    }
  }

  // the other results take the type # stands for
  const statements: {[code: string]: string[]} = {
    "lcl=>any( COND #( WHEN i = 1 THEN i ELSE CONV #( s ) ) ).": ["int4", "int4"],
    "lcl=>any( COND #( WHEN i = 1 THEN i ELSE VALUE #( ) ) ).": ["int4", "int4"],
    "lcl=>any( COND #( WHEN i = 1 THEN mix ELSE VALUE #( a = 'a' b = 2 ) ) ).": ["struct", "struct"],
    "lcl=>any( COND #( WHEN i = 1 THEN mix ELSE VALUE #( BASE mix a = 'b' ) ) ).": ["struct", "struct"],
    "lcl=>any( COND #( WHEN i = 1 THEN itab ELSE VALUE #( FOR w IN itab ( w ) ) ) ).": ["table", "table"],
    "lcl=>any( COND #( WHEN i = 1 THEN ref ELSE REF #( i ) ) ).": ["datareference", "datareference"],
    "lcl=>any( COND #( WHEN i = 1 THEN obj ELSE NEW #( 'a' ) ) ).": ["objectreference", "objectreference"],
    "lcl=>tab( SWITCH #( i WHEN 1 THEN itab ELSE VALUE #( ( 1 ) ) ) ).": ["table", "table"],
    "lcl=>clike( COND #( WHEN i = 1 THEN CONV #( i ) ELSE CONV #( c3 ) ) ).": ["string", "string", "string"],
    "lcl=>clike( SWITCH #( i WHEN 1 THEN c3 ELSE COND #( WHEN i = 2 THEN i + 1 ) ) ).": ["c3", "c3"],
    "lcl=>numeric( COND #( LET y = i IN WHEN i = 1 THEN y ELSE 2 ) ).": ["int4"],
    "lcl=>numeric( SWITCH #( LET y = c3 IN i WHEN 1 THEN y ELSE 2 ) ).": ["decfloat34"],
    "lcl=>clike( REDUCE #( INIT z = VALUE #( ) y = 1 FOR j = 1 UNTIL j > 3 NEXT z = z y = y ) ).": ["string", "string"],
    "lcl=>clike( REDUCE #( INIT z = c3 y = 1 FOR w IN itab NEXT z = z y = y + w ) ).": ["c3"],
    "lcl=>clike( REDUCE #( INIT z = i y = c3 FOR w IN itab NEXT z = z + w y = y ) ).": ["string"],
    "lcl=>clike( REDUCE #( LET k = i IN INIT z = k FOR w IN itab NEXT z = z + w ) ).": ["string"],

    // the positions
    "lcl=>val( COND #( WHEN i = 1 THEN c3 ) ).": ["c3"],
    "lcl=>numeric( q = COND #( WHEN i = 1 THEN c3 ) ).": ["decfloat34"],
    "CALL METHOD lcl=>numeric( COND #( WHEN i = 1 THEN c3 ) ).": ["decfloat34"],
    "CALL METHOD lcl=>numeric EXPORTING q = SWITCH #( i WHEN 1 THEN c3 ).": ["decfloat34"],
    "s = lcl=>func( REDUCE #( INIT z = i FOR w IN itab NEXT z = z + w ) ).": ["string"],
    "obj = NEW lcl( COND #( WHEN i = 1 THEN c3 ) ).": ["c3"],
    "CREATE OBJECT obj EXPORTING q = COND #( WHEN i = 1 THEN c3 ).": ["c3"],
    "RAISE EXCEPTION NEW lcx( COND #( WHEN i = 1 THEN c3 ) ).": ["decfloat34"],
    "RAISE EXCEPTION NEW lcx( q = COND #( WHEN i = 1 THEN c3 ) ).": ["decfloat34"],
    "RAISE EXCEPTION TYPE lcx EXPORTING q = COND #( WHEN i = 1 THEN c3 ).": ["decfloat34"],
    "i = COND #( WHEN i = 1 THEN 1 ELSE THROW lcx( COND #( WHEN i = 1 THEN c3 ) ) ).": ["int4", "decfloat34"],

    // a type that is not known stays void
    "lcl=>clike( COND #( WHEN i = 1 THEN cl_unknown=>c ELSE VALUE #( ) ) ).": ["void", "void"],

    // not the whole actual parameter, or no parameter of a generic type: the type of the first result, or of the target
    "lcl=>numeric( COND #( WHEN i = 1 THEN c3 ) + 1 ).": ["c3"],
    "lcl=>numeric( REDUCE #( INIT z = c3 FOR w IN itab NEXT z = z ) + 1 ).": ["c3"],
    "<num> = COND #( WHEN i = 1 THEN c3 ).": ["c3"],
    "s = |{ COND #( WHEN i = 1 THEN i ) }|.": ["int4"],
    "DATA(v) = REDUCE #( INIT z = i FOR w IN itab NEXT z = z + w ).": ["int4"],
    "s = COND #( WHEN i = 1 THEN i ).": ["string"],
  };
  for (const code of Object.keys(statements)) {
    it(code, () => {
      expect(check(code)).to.deep.equal([]);
      expect(inferredTypes(code)).to.deep.equal(statements[code]);
    });
  }

  for (const code of [
    "lcl=>numeric( COND #( WHEN i = 1 THEN i + 1 ) ).",
    "lcl=>clike( SWITCH #( i WHEN 1 THEN strlen( s ) ) ).",
    "lcl=>clike( COND #( WHEN i = 1 THEN nope ) ).",
    "lcl=>any( COND #( WHEN i = 1 THEN mix ELSE VALUE #( nope = 2 ) ) ).",
  ]) {
    it("error, " + code, () => {
      expect(check(code).length).to.equal(1);
    });
  }

});
