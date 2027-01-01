import {expect} from "chai";
import {check, inferredTypes} from "./_generic_parameter";

const calculated = "COND #( WHEN i = 1 THEN i + 1 ELSE 3 )";

describe("syntax, # of a constructor expression in an operand position of a known type", () => {

  // numeric positions of type i, $ is the constructor expression
  const integers = [
    "DO $ TIMES. ENDDO.",
    "LOOP AT itab INTO i FROM $. ENDLOOP.",
    "LOOP AT itab INTO i TO $. ENDLOOP.",
    "LOOP AT itab INTO i STEP $. ENDLOOP.",
    "READ TABLE itab INTO i INDEX $.",
    "DELETE itab INDEX $.",
    "DELETE itab FROM $.",
    "DELETE itab TO $.",
    "DELETE itab FROM $ TO 3 STEP 1.",
    "MODIFY itab INDEX $ FROM i.",
    "INSERT i INTO itab INDEX $.",
    "INSERT `a` INTO strings INDEX $.",
    "INSERT LINES OF itab FROM $ INTO TABLE itab.",
    "INSERT LINES OF itab TO $ INTO TABLE itab.",
    "INSERT LINES OF itab FROM 1 STEP $ INTO TABLE itab.",
    "APPEND LINES OF itab FROM $ TO itab.",
    "APPEND LINES OF itab TO $ TO itab.",
    "APPEND LINES OF itab FROM 1 TO 3 STEP $ TO itab.",
    "itab = VALUE ty( ( LINES OF itab FROM $ ) ).",
    "itab = VALUE ty( ( LINES OF itab TO $ ) ).",
    "itab = VALUE ty( ( LINES OF itab FROM 1 STEP $ ) ).",
    "itab = VALUE ty( FOR w IN itab FROM $ ( w ) ).",
    "itab = VALUE ty( FOR w IN itab TO $ ( w ) ).",
    "itab = VALUE ty( FOR w IN itab FROM 1 STEP $ ( w ) ).",
    "itab = VALUE ty( FOR GROUPS g OF w IN itab FROM $ GROUP BY w ( g ) ).",
    "SHIFT s BY $ PLACES.",
    "GET BIT $ OF x2 INTO i.",
    "SET BIT $ OF x2.",
    "SET BIT 1 OF x2 TO $.",
    "FIND `a` IN SECTION OFFSET $ OF s.",
    "FIND `a` IN SECTION LENGTH $ OF s.",
    "FIND `a` IN TABLE strings FROM $.",
    "FIND `a` IN TABLE strings TO 1 OFFSET $.",
    "REPLACE `a` IN SECTION OFFSET $ OF s WITH `b`.",
    "REPLACE SECTION OFFSET 1 LENGTH $ OF s WITH `b`.",
    "REPLACE ALL OCCURRENCES OF `a` IN TABLE strings FROM $ WITH `b`.",
    "REPLACE ALL OCCURRENCES OF `a` IN TABLE strings TO 1 OFFSET $ WITH `b`.",
    "s = repeat( val = s occ = $ ).",
    "s = substring( val = s off = $ ).",
  ];
  const prefix = "TYPES ty TYPE STANDARD TABLE OF i WITH EMPTY KEY. DATA strings TYPE STANDARD TABLE OF string WITH EMPTY KEY. ";
  const expressions = [
    calculated,
    "SWITCH #( i WHEN 1 THEN i + 1 ELSE 3 )",
    "COND #( WHEN i = 1 THEN 'ab' )",
    "CONV #( s )",
  ];
  for (const template of integers) {
    it(`type i, ${template}`, () => {
      for (const expression of expressions) {
        const code = prefix + template.replace("$", expression);
        expect(check(code), code).to.deep.equal([]);
        expect(inferredTypes(code), code).to.deep.equal(["int4"]);
      }
    });
  }

  const valid: {[code: string]: string[]} = {
    // the number of seconds is of type f
    [`WAIT UP TO ${calculated} SECONDS.`]: ["float"],
    "WAIT UP TO COND #( WHEN i = 1 THEN '0.5' ELSE 1 ) SECONDS.": ["float"],
    "WAIT UP TO EXACT i( i + 1 ) SECONDS.": [],
    "DO EXACT #( i + 1 ) TIMES. ENDDO.": ["int4"],
    "DO VALUE #( ) TIMES. ENDDO.": ["int4"],
    "DO REDUCE #( INIT z = i FOR w IN itab NEXT z = z + w ) TIMES. ENDDO.": ["int4"],
    "DO COND #( LET h = 1 IN WHEN i = 1 THEN LET k = 2 IN h + k ) TIMES. ENDDO.": ["int4"],
    "DO COND #( WHEN i = 1 THEN <any> ELSE i + 1 ) TIMES. ENDDO.": ["int4"],

    // the row type of the table
    [`READ TABLE itab FROM ${calculated} INTO i.`]: ["int4"],
    [`DELETE TABLE itab FROM ${calculated}.`]: ["int4"],
    [`READ TABLE head FROM ${calculated} INTO i.`]: ["int4"],
    "DATA st TYPE STANDARD TABLE OF string WITH EMPTY KEY. READ TABLE st FROM COND #( WHEN i = 1 THEN i + 1 ) INTO s.": ["string"],
    "DATA st LIKE STANDARD TABLE OF mix WITH EMPTY KEY. READ TABLE st FROM VALUE #( b = 1 ) INTO mix.": ["struct"],
    "DATA st LIKE STANDARD TABLE OF mix WITH EMPTY KEY. DELETE TABLE st FROM COND #( WHEN i = 1 THEN VALUE #( ) ELSE mix ).":
      ["struct", "struct"],
    "DATA st LIKE STANDARD TABLE OF ref WITH EMPTY KEY. READ TABLE st FROM NEW #( 5 ) INTO ref.": ["datareference"],
    "DATA st LIKE STANDARD TABLE OF chl WITH EMPTY KEY. DELETE TABLE st FROM COND #( WHEN i = 1 THEN i + 1 ).": ["struct"],

    // the type of the whole expression
    "itab = VALUE #( BASE COND #( WHEN i = 1 THEN VALUE #( ) ELSE itab ) ( 1 ) ).": ["table", "table", "table"],
    "itab = VALUE #( BASE VALUE #( ( 1 ) ) ( 1 ) ).": ["table", "table"],
    "itab = VALUE #( ( LINES OF COND #( WHEN i = 1 THEN VALUE #( ) ELSE itab ) ) ).": ["table", "table", "table"],
    "mix = VALUE #( BASE CORRESPONDING #( mix ) b = 1 ).": ["struct", "struct"],
    "DATA(y) = VALUE #( BASE COND #( WHEN i = 1 THEN itab ) ( 1 ) ).": ["table", "table"],
  };
  for (const code of Object.keys(valid)) {
    it(code, () => {
      expect(check(code)).to.deep.equal([]);
      expect(inferredTypes(code)).to.deep.equal(valid[code]);
    });
  }

  // a table that is not known, or not known completely
  const unknown = [
    `DATA voided TYPE cl_voided=>table. READ TABLE voided FROM ${calculated} TRANSPORTING NO FIELDS.`,
    `DATA voided TYPE cl_voided=>table. DELETE voided FROM ${calculated}.`,
    `DATA voided TYPE cl_voided=>table. DELETE voided FROM VALUE #( f = 1 ).`,
    `DATA voided TYPE cl_voided=>table. DELETE TABLE voided FROM ${calculated}.`,
    `DATA voided TYPE cl_voided=>table. MODIFY TABLE voided FROM ${calculated}.`,
    `DATA voided TYPE cl_voided=>table. MODIFY voided INDEX ${calculated} FROM VALUE #( f = 1 ).`,
    `FIELD-SYMBOLS <tab> TYPE STANDARD TABLE. DELETE <tab> FROM ${calculated}.`,
    `FIELD-SYMBOLS <tab> TYPE STANDARD TABLE. LOOP AT <tab> TRANSPORTING NO FIELDS FROM ${calculated} WHERE table_line = 1. ENDLOOP.`,
  ];
  for (const code of unknown) {
    it(`ok, ${code}`, () => {
      expect(check(code)).to.deep.equal([]);
    });
  }

  const underivable = `No type can be derived for "COND #", its first result is calculated`;
  const number = `The result of "COND #" is a number, it cannot be converted to the type of the operand`;
  const invalid: {[code: string]: string} = {
    // no type is known here
    [`i = lines( ${calculated} ).`]: underivable,
    [`i = abs( ${calculated} ).`]: underivable,
    [`i = nmax( val1 = ${calculated} val2 = 1 ).`]: underivable,
    [`i = round( val = i dec = ${calculated} ).`]: underivable,
    [`s = escape( val = s format = ${calculated} ).`]: underivable,
    [`CASE ${calculated}. WHEN 1. ENDCASE.`]: underivable,
    [`FIND ${calculated} IN s.`]: underivable,
    [`REPLACE ${calculated} IN s WITH 'a'.`]: underivable,
    [`SPLIT ${calculated} AT 'a' INTO TABLE DATA(parts).`]: underivable,
    [`ASSIGN COMPONENT ${calculated} OF STRUCTURE mix TO <any>.`]: underivable,
    [`LOOP AT ${calculated} INTO i. ENDLOOP.`]: underivable,
    [`APPEND LINES OF ${calculated} TO itab.`]: underivable,
    [`INSERT LINES OF ${calculated} INTO TABLE itab.`]: underivable,
    [`GET BIT 1 OF ${calculated} INTO i.`]: underivable,

    // the operand does not fit the type of the position
    "WAIT UP TO EXACT #( i + 1 ) SECONDS.": "type f cannot be used in a lossless calculation",
    "DO CONV #( utc ) TIMES. ENDDO.": "Types not compatible",
    "LOOP AT itab INTO i FROM CONV #( itab ). ENDLOOP.": "Types not compatible",
    "DO COND #( WHEN i = 1 THEN itab ) TIMES. ENDDO.": "DO TIMES must be numeric",
    "DO COND #( WHEN i = 1 THEN SWITCH #( i WHEN 1 THEN mix ) ) TIMES. ENDDO.": "DO TIMES must be numeric",
    "DO REDUCE #( INIT z = itab FOR w IN itab NEXT z = z ) TIMES. ENDDO.": "DO TIMES must be numeric",
    "DO EXACT #( itab ) TIMES. ENDDO.": "DO TIMES must be numeric",
    "DO VALUE #( itabs[ 1 ] OPTIONAL ) TIMES. ENDDO.": "DO TIMES must be numeric",
    "DO NEW #( 5 ) TIMES. ENDDO.": "infer type",
    "SHIFT s BY COND #( WHEN i = 1 THEN NEW #( 5 ) ) PLACES.": "infer type",
    "DELETE itab INDEX CAST #( ref ).": "infer type",
    "READ TABLE itab INTO i INDEX REF #( i ).": "INDEX must be simple",
    "READ TABLE itab FROM COND #( WHEN i = 1 THEN itab ) INTO i.": "FROM must be compatible",
    "DATA st LIKE STANDARD TABLE OF mix WITH EMPTY KEY. READ TABLE st FROM CONV #( i ) INTO mix.": "Types not compatible",
    "DATA st LIKE STANDARD TABLE OF mix WITH EMPTY KEY. DELETE TABLE st FROM COND #( WHEN i = 1 THEN i + 1 ).": number,
    "itab = VALUE #( BASE COND #( WHEN i = 1 THEN i + 1 ) ( 1 ) ).": number,
    "itab = VALUE #( ( LINES OF COND #( WHEN i = 1 THEN i + 1 ) ) ).": number,
    "s = repeat( val = s occ = utc ).": "not compatible",
  };
  for (const code of Object.keys(invalid)) {
    it(`error, ${code}`, () => {
      const declarations = code.includes("itabs") ? "DATA itabs LIKE STANDARD TABLE OF itab WITH EMPTY KEY. " : "";
      // a source that is checked twice, as of ASSIGN COMPONENT, gives the same finding twice
      const found = Array.from(new Set(check(declarations + code)));
      expect(found.length, found.join()).to.equal(1);
      expect(found[0]).to.contain(invalid[code]);
    });
  }

});
