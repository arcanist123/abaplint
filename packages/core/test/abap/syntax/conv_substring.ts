import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, CONV of a substring whose length is only known at runtime", () => {
  const program = (statement: string): string => `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES ty_ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES ty_ref TYPE REF TO data.
TYPES ty_obj TYPE REF TO object.
TYPES: BEGIN OF ty_chars,
         a TYPE ty_c2,
         b TYPE ty_c2,
       END OF ty_chars.
TYPES: BEGIN OF ty_mix,
         a TYPE ty_c2,
         b TYPE i,
       END OF ty_mix.
TYPES: BEGIN OF ty_int,
         b TYPE i,
         a TYPE ty_c2,
       END OF ty_int.
TYPES: BEGIN OF ty_deep,
         a TYPE ty_c2,
         b TYPE string,
       END OF ty_deep.
TYPES: BEGIN OF ty_row,
         mix TYPE ty_mix,
         int TYPE ty_int,
       END OF ty_row.
TYPES ty_int_rows TYPE STANDARD TABLE OF ty_int WITH DEFAULT KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS three TYPE i VALUE 3.
    DATA variable TYPE i.
    CLASS-METHODS get RETURNING VALUE(result) TYPE ty_mix.
    CLASS-METHODS run IMPORTING int TYPE ty_int.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
DATA obj TYPE REF TO lcl.
DATA char_rows TYPE STANDARD TABLE OF ty_chars WITH DEFAULT KEY.
DATA int_rows TYPE ty_int_rows.
DATA header TYPE STANDARD TABLE OF ty_c4 WITH HEADER LINE.
DATA txt TYPE ty_c4.
DATA num TYPE n LENGTH 4.
DATA dat TYPE d.
DATA hex TYPE x LENGTH 2.
DATA str TYPE string.
DATA xstr TYPE xstring.
DATA char TYPE ty_chars.
DATA mix TYPE ty_mix.
DATA int TYPE ty_int.
DATA row TYPE ty_row.
DATA ref TYPE REF TO data.
DATA mix_ref TYPE REF TO ty_mix.
DATA txt_ref TYPE REF TO ty_c4.
DATA len TYPE i.
DATA off TYPE i.
CONSTANTS three TYPE i VALUE 3.
FIELD-SYMBOLS <c4> TYPE ty_c4.
FIELD-SYMBOLS <c> TYPE c.
START-OF-SELECTION.
${statement}`;

  const valid = [
    // whatever the type is
    ...["ty_mix", "ty_int", "ty_deep", "ty_chars", "ty_row", "ty_ints", "ty_int_rows", "ty_c2", "string", "xstring", "i", "d", "utclong"]
      .map(type => `DATA(val) = CONV ${type}( txt+1(len) ).`),
    // whatever the substring is
    ...["txt+off", "txt+off(*)", "txt(len)", "txt+1(obj->variable)", "num+1(len)", "dat+1(len)", "hex(len)", "char+1(len)",
      "mix-a(len)", "mix(len)", "mix_ref->a(len)", "txt_ref->*(len)", "<c4>+1(len)", "header+1(len)",
      "char_rows[ 1 ]-a(len)", "char_rows[ 1 ]-a+off"]
      .flatMap(operand => ["ty_mix", "ty_int", "ty_ints"].map(type => `DATA(val) = CONV ${type}( ${operand} ).`)),
    "DATA(val) = CONV utclong( num+1(len) ).",
    "DATA(val) = CONV utclong( hex(len) ).",
    // the offset, the length or the field is declared in LET
    "int = CONV ty_int( LET z = 1 IN txt+1(len) ).",
    "int = CONV ty_int( LET z = len IN txt+1(z) ).",
    "int = CONV #( LET z = txt IN z+1(len) ).",
    // the type is taken from the target
    "mix = CONV #( txt+1(len) ).",
    "int = CONV #( num+1(len) ).",
    "int_rows = CONV #( txt+1(len) ).",
    "row = VALUE #( mix = CONV #( txt+1(len) ) int = CONV ty_int( txt+off ) ).",
    "int_rows = VALUE #( ( CONV #( txt+1(len) ) ) ( CONV ty_int( num(len) ) ) ).",
    "lcl=>run( CONV #( txt+1(len) ) ).",
    "lcl=>run( int = CONV ty_int( txt+1(len) ) ).",
    "APPEND CONV #( txt+1(len) ) TO int_rows.",
    "INSERT CONV #( txt+1(len) ) INTO TABLE int_rows.",
    "INSERT CONV ty_int( txt+1(len) ) INTO int_rows INDEX 1.",
    "MODIFY int_rows FROM CONV #( txt+1(len) ) INDEX 1.",
    "READ TABLE int_rows WITH KEY table_line = CONV #( txt+1(len) ) TRANSPORTING NO FIELDS.",
    "int = COND #( WHEN len = 1 THEN CONV #( txt+1(len) ) ).",
    "mix = CONV ty_mix( CONV #( txt+1(len) ) ).",
    "IF int = CONV ty_int( txt+1(len) ).\nENDIF.",
    // the result has the type of CONV
    "txt+1(len) = CONV ty_mix( txt+1(len) ).",
    // compared by the type
    "DATA(val) = CONV ty_mix( txt+1(2) ).",
    "DATA(val) = CONV ty_mix( <c>+1(len) ).",
    "DATA(val) = CONV ty_chars( str+1(len) ).",
    "DATA(val) = CONV ty_mix( lcl=>get( )-a(len) ).",
  ];

  for (const statement of valid) {
    it("valid, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues[0]?.getMessage()).to.equal(undefined);
      // an unknown name is only reported in a statement that parses, and not as the length behind a method call
      if (/\b(len|off)\b/.test(statement) && statement.includes("get( )") === false) {
        const unknown = runProgram(program(statement.replace(/\b(len|off)\b/, "unknown_name")));
        expect(unknown[0]?.getMessage()).to.include("unknown_name");
      }
    });
  }

  const notConvertible = [
    // a static length
    "DATA(val) = CONV ty_mix( txt+1(3) ).",
    "DATA(val) = CONV ty_int( txt+1(2) ).",
    "DATA(val) = CONV ty_mix( txt+off(3) ).",
    "DATA(val) = CONV ty_mix( txt(three) ).",
    "DATA(val) = CONV ty_mix( txt+1(lcl=>three) ).",
    "DATA(val) = CONV ty_mix( txt+1(obj->three) ).",
    "DATA(val) = CONV ty_ints( txt+1(2) ).",
    "DATA(val) = CONV ty_int( char_rows[ 1 ]-a(2) ).",
    "mix = CONV #( txt+1(3) ).",
    "row = VALUE #( mix = CONV #( txt+1(3) ) ).",
    "APPEND CONV #( txt+1(3) ) TO int_rows.",
    "lcl=>run( CONV #( txt+1(3) ) ).",
    // a part of a string, a generic field symbol, the result of a method
    "DATA(val) = CONV ty_mix( str+1(len) ).",
    "DATA(val) = CONV ty_int( str+1(len) ).",
    "DATA(val) = CONV ty_mix( xstr(len) ).",
    "DATA(val) = CONV ty_int( <c>+1(len) ).",
    "DATA(val) = CONV ty_ints( <c>+1(len) ).",
    "DATA(val) = CONV ty_int( lcl=>get( )-a(len) ).",
    // an expression
    "DATA(val) = CONV ty_mix( txt+1(len) && txt ).",
    "DATA(val) = CONV ty_mix( txt+1(len) + 1 ).",
    // a reference
    "DATA(val) = CONV ty_ref( txt+1(len) ).",
    "DATA(val) = CONV ty_obj( txt+1(len) ).",
    "DATA(val) = CONV ty_ref( char_rows[ 1 ]-a(len) ).",
    "ref = CONV #( txt+1(len) ).",
  ];

  for (const statement of notConvertible) {
    it("not convertible, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.match(/^CONV: /);
    });
  }

  it("parentheses around the substring", () => {
    const issues = runProgram(program("DATA(val) = CONV ty_mix( ( txt+1(len) ) )."));
    expect(issues[0]?.getMessage()).to.include("Parentheses are only allowed around a calculation");
  });

  // the result is a structure, which has to fit the target
  for (const statement of [
    "int = CONV ty_mix( txt+1(len) ).",
    "txt = CONV ty_mix( txt+1(len) ).",
    "txt+1(len) = CONV ty_int( txt+1(len) ).",
  ]) {
    it("target does not fit, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.equal("Incompatible types");
    });
  }
});
