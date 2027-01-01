import {expect} from "chai";
import {runProgram} from "./syntax";

const program = (body: string): string => `
REPORT zcompare_byte.
TYPES: BEGIN OF ENUM color, red, green, END OF ENUM color.
TYPES hex4 TYPE x LENGTH 4.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS num RETURNING VALUE(r) TYPE i.
    CLASS-METHODS str RETURNING VALUE(r) TYPE string.
    CLASS-METHODS xstr RETURNING VALUE(r) TYPE xstring.
    CLASS-METHODS hex RETURNING VALUE(r) TYPE hex4.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD num.
  ENDMETHOD.
  METHOD str.
  ENDMETHOD.
  METHOD xstr.
  ENDMETHOD.
  METHOD hex.
  ENDMETHOD.
ENDCLASS.
DATA x TYPE x LENGTH 4.
DATA y TYPE xstring.
DATA c TYPE c LENGTH 4.
DATA s TYPE string.
DATA i TYPE i.
DATA f TYPE f.
DATA d TYPE d.
DATA u TYPE utclong.
DATA col TYPE color.
DATA ref TYPE REF TO i.
DATA xref TYPE REF TO xstring.
DATA: BEGIN OF bytes, a TYPE x LENGTH 2, b TYPE x LENGTH 2, END OF bytes.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA xtab TYPE STANDARD TABLE OF xstring WITH EMPTY KEY.
DATA x_header TYPE STANDARD TABLE OF x WITH HEADER LINE.
DATA: BEGIN OF struct_header OCCURS 0, a TYPE x LENGTH 2, END OF struct_header.
DATA: BEGIN OF chars, a TYPE c LENGTH 2, b TYPE n LENGTH 2, END OF chars.
DATA int_header TYPE STANDARD TABLE OF i WITH HEADER LINE.
CONSTANTS hex TYPE x LENGTH 1 VALUE '01'.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <seq> TYPE xsequence.
START-OF-SELECTION.
${body}`;

const issuesOf = (body: string) => runProgram(program(body)).map(i => i.getMessage());

const message = (operator: string) => `${operator} operands must be byte-like (data type X or XSTRING)`;

describe("syntax.ts, operands of the comparison operators for byte-like data", () => {

  const errors: [string, string][] = [
    ["BYTE-CO", "c BYTE-CO x"],
    ["BYTE-CN", "x BYTE-CN c"],
    ["BYTE-CA", "s BYTE-CA y"],
    ["BYTE-NA", "x BYTE-NA i"],
    ["BYTE-CS", "x BYTE-CS '01'"],
    ["BYTE-NS", "'01' BYTE-NS x"],
    ["BYTE-CA", "x BYTE-CA `01`"],
    ["BYTE-CO", "x BYTE-CO 1"],
    ["BYTE-CO", "bytes BYTE-CO x"],
    ["BYTE-CS", "xstrlen( x ) BYTE-CS x"],
    ["O", "c O x"],
    ["O", "x O c"],
    ["Z", "x Z '01'"],
    ["M", "x M 1"],
    ["Z", "i Z x"],
    ["O", "bytes O x"],
    ["M", "x M bytes"],
    ["O", "x O CONV i( 1 )"],
    ["O", "f O x"],
    ["O", "d O x"],
    ["O", "u O x"],
    ["O", "col O x"],
    ["O", "ref O x"],
    ["M", "x M space"],
    ["Z", "x Z sy-index"],
    ["O", "x O -1"],
    ["O", "x O itab"],
    ["O", "x O xtab"],
    ["O", "xtab O x"],
    ["O", "x_header[] O x"],
    ["O", "struct_header O x"],
    ["O", "to_upper( s ) O x"],
    ["O", "x O boolc( i = 1 )"],
    ["O", "x O xsdbool( i = 1 )"],
    ["O", "x O |a|"],
    ["O", "x O s && s"],
    ["O", "lcl=>num( ) O x"],
    ["O", "x O lcl=>num( )"],
    ["O", "itab[ 1 ] O x"],
    ["O", "x O itab[ 1 ]"],
    ["O", "CONV i( 1 ) O x"],
    ["O", "x O utclong_current( )"],
    ["O", "x O strlen( s && s )"],
    ["O", "x O strlen( to_upper( s ) )"],
    ["O", "x O find( val = s sub = 'a' )"],
    ["M", "x M count( val = s sub = 'a' )"],
    ["O", "u O strlen( s )"],
    ["O", "bytes O strlen( s )"],
    ["O", "itab O strlen( s )"],
    ["O", "x_header[] O strlen( s )"],
    ["O", "ref O strlen( s )"],
    ["O", "col O strlen( s )"],
    ["O", "i + 1 O strlen( s )"],
    ["O", "abs( i + 1 ) O strlen( s )"],
    ["O", "s && s O strlen( s )"],
    ["O", "to_upper( s ) O strlen( s )"],
    ["O", "boolc( i = 1 ) O strlen( s )"],
    ["O", "strlen( lcl=>str( ) ) O strlen( s )"],
    ["O", "i O i + 1"],
    ["O", "i O strlen( lcl=>str( ) )"],
    ["BYTE-CO", "i BYTE-CO strlen( s && s )"],
    ["O", "s && s O i"],
    ["O", "i O s && s"],
    ["BYTE-CO", "x BYTE-CO s && s"],
  ];
  for (const [operator, condition] of errors) {
    it("error, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([message(operator)]);
    });
  }

  // the numeric function on the right is not accepted after a bit expression either
  const afterBitExpression = [
    "x BIT-AND y O strlen( s )",
    "BIT-NOT x O strlen( s )",
  ];
  for (const condition of afterBitExpression) {
    it("error, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal(["Incompatible types for comparison"]);
    });
  }

  const ok = [
    "x BYTE-CO y",
    "x BYTE-CN y",
    "x BYTE-CA y",
    "x BYTE-NA y",
    "x BYTE-CS y",
    "y BYTE-NS x",
    "x O y",
    "x Z y",
    "x M y",
    "x BIT-AND y BYTE-CA x",
    "x+1(1) O y",
    "x Z y BIT-OR x",
    "x M ( x BIT-XOR y )",
    "( x ) M x",
    "BIT-NOT x O y",
    "CONV xstring( x ) M x",
    "x BYTE-CO bytes-a",
    "hex O <x>",
    "<seq> BYTE-NA hex",
    "xref->* BYTE-CO x",
    "xtab[ 1 ] BYTE-CO x",
    "x BYTE-CO xtab[ 1 ]",
    "x_header O x",
    "lcl=>xstr( ) Z x",
    "x Z lcl=>xstr( )",
    "lcl=>hex( ) O x",
    "x O VALUE xstring( )",
    "x O strlen( s )",
    "x M strlen( c )",
    "x Z xstrlen( y )",
    "x BYTE-CO lines( itab )",
    "x BYTE-NS abs( i )",
    "x BYTE-CS ( xstrlen( x ) )",
    "x O sqrt( f )",
    "x BYTE-CN numofchar( s )",
    "x O abs( -1 )",
    "CONV hex4( x ) O xstrlen( x )",
    "lcl=>hex( ) O xstrlen( x )",
    "c BYTE-CO strlen( s )",
    "s BYTE-CO strlen( s )",
    "i O lines( itab )",
    "f Z lines( itab )",
    "'01' M lines( itab )",
    "5 O lines( itab )",
    "strlen( s ) O strlen( s )",
    "lcl=>num( ) O strlen( s )",
    "lcl=>str( ) BYTE-CA strlen( s )",
    "chars O strlen( s )",
    "int_header O strlen( s )",
    "CONV i( c ) O strlen( s )",
  ];
  for (const condition of ok) {
    it("ok, " + condition, () => {
      expect(issuesOf(`IF ${condition}.\nENDIF.`)).to.deep.equal([]);
    });
  }

  const generic: [string, boolean][] = [
    ["any", true],
    ["data", true],
    ["xsequence", true],
    ["x", true],
    ["simple", false],
    ["clike", false],
    ["csequence", false],
    ["c", false],
    ["n", false],
    ["numeric", false],
    ["p", false],
    ["decfloat", false],
    ["ANY TABLE", false],
    ["REF TO object", false],
  ];
  for (const [type, valid] of generic) {
    for (const [operator, condition] of [["O", "par O hex"], ["BYTE-CO", "hex BYTE-CO par"]]) {
      it(`${valid ? "ok" : "error"}, TYPE ${type}, ${condition}`, () => {
        const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING par TYPE ${type}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    CONSTANTS hex TYPE x LENGTH 1 VALUE '01'.
    IF ${condition}.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;
        expect(runProgram(abap).map(i => i.getMessage())).to.deep.equal(valid ? [] : [message(operator)]);
      });
    }
  }

  // the bit pattern on the right of O, Z and M
  const typed = (type: string, body: string) => runProgram(program(`FIELD-SYMBOLS <fs> TYPE ${type}.
${body}`)).map(i => i.getMessage());
  const patterns: [string, boolean][] = [
    ["any", true],
    ["data", true],
    ["simple", true],
    ["x", true],
    ["xsequence", true],
    ["clike", true],
    ["csequence", true],
    ["c", true],
    ["n", true],
    ["numeric", true],
    ["p", true],
    ["decfloat", true],
    ["ANY TABLE", true],
    ["INDEX TABLE", true],
    ["STANDARD TABLE", true],
    ["hex4", true],
    ["i", false],
    ["string", false],
    ["color", false],
    ["REF TO data", false],
    ["REF TO object", false],
  ];
  for (const [type, valid] of patterns) {
    for (const operator of ["O", "Z", "M"]) {
      it(`${valid ? "ok" : "error"}, x ${operator} <fs> TYPE ${type}`, () => {
        expect(typed(type, `IF x ${operator} <fs>.\nENDIF.`)).to.deep.equal(valid ? [] : [message(operator)]);
      });
    }
  }

  const simpleOk = [
    "IF y O <fs>. ENDIF.",
    "IF xref->* O <fs>. ENDIF.",
    "IF x_header O <fs>. ENDIF.",
    "IF lcl=>xstr( ) O <fs>. ENDIF.",
    "IF ( x ) O ( <fs> ). ENDIF.",
    "IF x O <fs>+0(1). ENDIF.",
    "IF NOT x O <fs>. ENDIF.",
    "IF i = 1 AND ( x O <fs> OR x Z <fs> ). ENDIF.",
    "CHECK x M <fs>.",
    "ASSERT x O <fs>.",
    "WHILE x O <fs>. ENDWHILE.",
    "DATA(flag) = xsdbool( x O <fs> ).",
    "i = COND i( WHEN x O <fs> THEN 1 ).",
    "LOOP AT xtab INTO y WHERE table_line O <fs>. ENDLOOP.",
    // compared with a bit expression it can be on both sides, also of the other operators
    "IF x BIT-AND y O <fs>. ENDIF.",
    "IF <fs> O x BIT-AND y. ENDIF.",
    "IF <fs> Z BIT-NOT x. ENDIF.",
    "IF <fs> M bit-set( 1 ). ENDIF.",
    "IF <fs> O ( x BIT-OR y ). ENDIF.",
    "IF BIT-NOT <fs> O x. ENDIF.",
    "IF <fs> BYTE-CO x BIT-AND y. ENDIF.",
    "IF x BIT-AND y BYTE-CS <fs>. ENDIF.",
  ];
  for (const statement of simpleOk) {
    it("ok, TYPE simple, " + statement, () => {
      expect(typed("simple", statement)).to.deep.equal([]);
    });
  }

  const genericErrors: [string, string, string][] = [
    ["simple", "O", "<fs> O x"],
    ["simple", "Z", "<fs> Z <fs>"],
    ["simple", "M", "( <fs> ) M x"],
    ["simple", "O", "<fs> O lcl=>xstr( )"],
    ["simple", "O", "i O <fs>"],
    ["simple", "O", "c O <fs>"],
    ["simple", "O", "itab O <fs>"],
    ["simple", "O", "x_header[] O <fs>"],
    ["simple", "O", "xstrlen( x ) O <fs>"],
    ["simple", "O", "x O COND #( WHEN i = 1 THEN <fs> )"],
    ["simple", "BYTE-CO", "x BYTE-CO <fs>"],
    ["simple", "BYTE-CS", "<fs> BYTE-CS x"],
    ["clike", "O", "<fs> O x"],
    ["clike", "O", "x O <fs> && s"],
    ["clike", "O", "x BIT-AND y O <fs>"],
    ["clike", "O", "<fs> O x BIT-AND y"],
    ["clike", "BYTE-CO", "x BYTE-CO <fs>"],
    ["c", "O", "<fs> O x"],
    ["c", "O", "x BIT-AND y O <fs>"],
    ["c", "BYTE-CA", "x BYTE-CA <fs>"],
    ["numeric", "O", "<fs> O x"],
    ["ANY TABLE", "O", "<fs> O x"],
    ["ANY TABLE", "BYTE-NS", "x BYTE-NS <fs>"],
  ];
  for (const [type, operator, condition] of genericErrors) {
    it(`error, TYPE ${type}, ${condition}`, () => {
      expect(typed(type, `IF ${condition}.\nENDIF.`)).to.deep.equal([message(operator)]);
    });
  }

  it("the bit pattern is a parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING smp TYPE simple chr TYPE c tab TYPE ANY TABLE.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    CONSTANTS hex TYPE x LENGTH 1 VALUE '01'.
    ASSERT hex O smp.
    ASSERT hex Z chr.
    ASSERT hex M tab.
  ENDMETHOD.
ENDCLASS.`;
    expect(runProgram(abap).map(i => i.getMessage())).to.deep.equal([]);
  });

});
