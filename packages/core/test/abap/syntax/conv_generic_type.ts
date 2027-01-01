import {expect} from "chai";
import {check, GENERIC, inferred} from "./_generic_parameter";

describe("syntax, CONV #( ) for a parameter of a generic type, the type of #", () => {

  const types: {[method: string]: {[operand: string]: string}} = {
    // the operand keeps its type if it matches the generic type, otherwise string
    clike: {
      "c3": "c3", "'ab'": "c2", "'a''b'": "c3", "n3": "n3", "d": "date", "t": "time", "s": "string", "chl": "struct", "chl-b": "date",
      "mix-a": "c3", "sy-datum": "date", "c4+1(2)": "c2", "c4+1": "c3", "c4+i(1)": "c1", "d(4)": "n4", "chl+0(2)": "c2", "mix+0(3)": "c3",
      "lcl=>func( 'a' )": "c3", "CONV c3( s )": "c3", "COND c3( WHEN i = 1 THEN 'a' )": "c3",
      "i": "string", "p5": "string", "f": "string", "x2": "string", "xs": "string", "utc": "string", "en": "string", "`a`": "string",
      "c3 && c3": "string", "|a|": "string", "i + 1": "string", "x2 BIT-AND x2": "string", "xsdbool( i = 1 )": "string",
      "to_upper( c3 )": "string", "strlen( s )": "string",
      // the type of the operand does not count as known
      "<c>": "string", "<any>": "string", "c4(i)": "string", "c4+i": "string", "'abc'(001)": "string", "LET z = i IN c3": "string",
      "CONV #( c3 )": "string", "COND #( WHEN i = 1 THEN c3 )": "string", "VALUE #( )": "string", "EXACT #( c3 )": "string",
    },
    csequence: {
      "c3": "c3", "'ab'": "c2", "s": "string", "lcl=>func( 'a' )": "c3", "chl+0(2)": "c2",
      "n3": "string", "d": "string", "t": "string", "chl": "string", "d(4)": "string", "i": "string", "x2": "string", "<c>": "string",
    },
    xsequence: {
      "x2": "x2", "xs": "xstring", "x5+1(2)": "x2",
      "c3": "xstring", "i": "xstring", "s": "xstring", "<x>": "xstring", "x2 BIT-AND x2": "xstring", "BIT-NOT x2": "xstring",
      // handled like a field of type c, if all components are character-like
      "chl": "xstring", "chl+0(2)": "xstring", "LET z = chl IN z": "xstring", "VALUE chl( a = 'a' )": "xstring", "mix+0(3)": "xstring",
    },
    numeric: {
      "i": "int4", "i8": "integer8", "i1": "int1", "i2": "int2", "p5": "p5/2", "f": "float", "d16": "decfloat16", "d34": "decfloat34",
      "1": "int4", "-5": "int4", "3000000000": "p8/0", "head": "int4", "itab[ 1 ]": "int4", "ref->*": "int4", "mix-b": "int4",
      "CONV i( s )": "int4",
      "c3": "decfloat34", "'1'": "decfloat34", "n3": "decfloat34", "d": "decfloat34", "s": "decfloat34", "x2": "decfloat34",
      "chl": "decfloat34", "<num>": "decfloat34", "i + 1": "decfloat34", "- i": "decfloat34", "abs( p5 )": "decfloat34",
      "strlen( s )": "decfloat34", "LET z = i IN z": "decfloat34", "CONV #( i )": "decfloat34",
    },
    decfloat: {"d16": "decfloat16", "d34": "decfloat34", "i": "decfloat34", "f": "decfloat34", "p5": "decfloat34", "c3": "decfloat34"},
    // the length of the operand or its predefined output length
    genc: {
      "c3": "c3", "'1.5'": "c3", "n3": "c3", "d": "c8", "t": "c6", "i": "c11", "i1": "c3", "i2": "c6", "i8": "c20", "1": "c11",
      "p5": "c11", "p8": "c16", "p1": "c2", "p16": "c33", "3000000000": "c16", "f": "c24", "zf": "c22", "d16": "c24", "d34": "c46",
      "x2": "c4", "x5": "c10", "utc": "c30", "head": "c11", "itab[ 1 ]": "c11", "chl+0(2)": "c2", "d(4)": "c4",
    },
    genn: {
      "n3": "n3", "c3": "n3", "d": "n8", "t": "n6", "i": "n10", "i1": "n3", "i2": "n5", "i8": "n19", "p8": "n15", "p1": "n1",
      "x2": "n10", "x5": "n10", "lcl=>func( 'a' )": "n3",
    },
    genx: {
      "x2": "x2", "c3": "x2", "c4": "x2", "'1'": "x1", "n3": "x4", "d": "x4", "t": "x4", "i": "x4", "i8": "x4", "p5": "x4", "f": "x4",
      "d16": "x4", "d34": "x4",
    },
    simple: {
      "i": "int4", "c3": "c3", "n3": "n3", "d": "date", "s": "string", "x2": "x2", "xs": "xstring", "utc": "utclong", "chl": "struct",
      "head": "int4", "x2 BIT-AND x2": "xstring", "xsdbool( i = 1 )": "string", "c3 && c3": "string",
    },
    any: {"i": "int4", "c3": "c3", "mix": "struct", "itab": "table", "head": "int4", "bit-set( 1 )": "xstring"},
    data: {"i": "int4", "c3": "c3", "mix": "struct", "itab": "table"},
    tab: {"itab": "table"},
    // the type of a calculation and of a numeric function does not count as known
    pack: {
      "p5": "p5/2", "f": "p16/0", "c16": "p16/0", "f + 1": "p8/0", "d16 + 1": "p8/0", "p5 * i": "p8/0", "- p5": "p8/0",
      "abs( p5 )": "p8/0", "floor( d34 )": "p8/0", "LET z = f IN z": "p8/0", "chl": "p8/0", "to_upper( s )": "p16/0",
    },
  };
  for (const method of Object.keys(types)) {
    for (const operand of Object.keys(types[method])) {
      it(`TYPE ${GENERIC[method]}, ${operand}`, () => {
        const code = `lcl=>${method}( CONV #( ${operand} ) ).`;
        expect(check(code)).to.deep.equal([]);
        expect(inferred(code)).to.equal(types[method][operand]);
      });
    }
  }

  const positions: {[code: string]: string} = {
    "lcl=>val( CONV #( i ) ).": "c11",
    "lcl=>genc( q = CONV #( i ) ).": "c11",
    "CALL METHOD lcl=>clike( CONV #( c4 ) ).": "c4",
    "CALL METHOD lcl=>numeric EXPORTING q = CONV #( p5 ).": "p5/2",
    "s = lcl=>func( CONV #( n3 ) ).": "n3",
    "s = |{ lcl=>func( q = CONV #( i ) ) }|.": "string",
    "obj = NEW lcl( CONV #( i ) ).": "c11",
    "CREATE OBJECT obj EXPORTING q = CONV #( t ).": "c6",
    "RAISE EXCEPTION NEW lcx( CONV #( i ) ).": "int4",
    "RAISE EXCEPTION TYPE lcx EXPORTING q = CONV #( c3 ).": "decfloat34",
  };
  for (const code of Object.keys(positions)) {
    it("position, " + code, () => {
      expect(check(code)).to.deep.equal([]);
      expect(inferred(code)).to.equal(positions[code]);
    });
  }

  for (const code of [
    "lcl=>clike( CONV #( itab ) ).",
    "lcl=>xsequence( CONV #( mix ) ).",
    "lcl=>xsequence( CONV #( LET z = mix IN z ) ).",
    "lcl=>xsequence( CONV #( itab ) ).",
    "lcl=>genx( CONV #( chl ) ).",
    "lcl=>genc( CONV #( nope ) ).",
    "lcl=>pack( c3 ).",
  ]) {
    it("error, " + code, () => {
      expect(check(code).length).to.equal(1);
    });
  }

  describe("structure for xsequence", () => {
    const declarations = `TYPES: BEGIN OF nested, a TYPE c LENGTH 2, s TYPE chl, END OF nested.
TYPES: BEGIN OF bytes, a TYPE x LENGTH 2, END OF bytes.
TYPES: BEGIN OF cbytes, a TYPE c LENGTH 2, b TYPE x LENGTH 2, END OF cbytes.
TYPES: BEGIN OF deep, a TYPE c LENGTH 2, b TYPE string, END OF deep.
TYPES: BEGIN OF refs, a TYPE c LENGTH 2, b TYPE REF TO i, END OF refs.
TYPES: BEGIN OF voided, a TYPE c LENGTH 2, b TYPE cl_void=>ty, END OF voided.
TYPES BEGIN OF incl.
INCLUDE TYPE chl AS grp RENAMING WITH SUFFIX _g.
TYPES: z TYPE t, END OF incl.
CLASS lcl2 DEFINITION.
  PUBLIC SECTION.
    CLASS-EVENTS ev EXPORTING VALUE(q) TYPE xsequence.
    CLASS-METHODS val IMPORTING VALUE(q) TYPE xsequence RETURNING VALUE(r) TYPE chl.
    CLASS-METHODS fire.
    METHODS constructor IMPORTING q TYPE xsequence.
ENDCLASS.
CLASS lcl2 IMPLEMENTATION.
  METHOD val.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
  METHOD fire.
    DATA l TYPE chl.
    RAISE EVENT ev EXPORTING q = CONV #( l ).
  ENDMETHOD.
ENDCLASS.
DATA: snested TYPE nested, sbytes TYPE bytes, scbytes TYPE cbytes, sdeep TYPE deep, srefs TYPE refs, svoided TYPE voided, sincl TYPE incl.
DATA: ctab TYPE STANDARD TABLE OF chl WITH DEFAULT KEY, chead TYPE STANDARD TABLE OF chl WITH HEADER LINE.
DATA: mhead TYPE STANDARD TABLE OF mix WITH HEADER LINE, cref TYPE REF TO chl, obj2 TYPE REF TO lcl2.
FIELD-SYMBOLS: <chl> TYPE chl, <xseq> TYPE xsequence.
`;

    for (const operand of ["snested", "snested-s", "sincl", "sincl-grp", "chead", "ctab[ 1 ]", "<chl>", "cref->*", "lcl2=>val( x2 )",
      "CONV #( chl )", "svoided"]) {
      it("fine, " + operand, () => {
        expect(check(declarations + `lcl=>xsequence( CONV #( ${operand} ) ).`)).to.deep.equal([]);
      });
    }

    for (const statement of [
      "chl = lcl2=>val( CONV #( chl ) ).",
      "obj2 = NEW lcl2( CONV #( chl ) ).",
      "CREATE OBJECT obj2 EXPORTING q = CONV #( chl ).",
      "CALL METHOD lcl=>xsequence EXPORTING q = CONV #( chl ).",
      "<xseq> = CONV #( chl ).",
    ]) {
      it("fine, " + statement, () => {
        expect(check(declarations + statement)).to.deep.equal([]);
      });
    }

    for (const operand of ["sbytes", "scbytes", "sdeep", "srefs", "ctab", "chead[]", "mhead"]) {
      it("error, " + operand, () => {
        expect(check(declarations + `lcl=>xsequence( CONV #( ${operand} ) ).`).length).to.equal(1);
      });
    }
  });

});
