import {expect} from "chai";
import {check, GENERIC, inferredTypes} from "./_generic_parameter";

const swit = (results: string) => `SWITCH #( i WHEN 1 THEN ${results} )`;
const cond = (results: string) => `COND #( WHEN i = 1 THEN ${results} )`;

describe("syntax, THROW behind the first THEN of SWITCH and COND", () => {

  const valid: {[code: string]: string[]} = {
    "i = SWITCH i( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ).": [],
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ).": ["int4"],
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) WHEN 2 THEN 3 ).": ["int4"],
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) WHEN 2 OR 3 THEN THROW lcx( 2 ) WHEN 4 THEN 3 ELSE 4 ).": ["int4"],
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 'abc' ).": ["int4"],
    "i = SWITCH i( i WHEN 1 THEN THROW SHORTDUMP lcx( 1 ) ).": [],
    "i = SWITCH #( i WHEN 1 THEN THROW RESUMABLE lcx( q = 1 ) ).": ["int4"],
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE THROW lcx( 2 ) ).": ["int4"],
    "i = SWITCH #( LET h = 1 IN i WHEN 1 THEN LET k = h IN THROW lcx( k ) ELSE h ).": ["int4"],
    "DATA(y) = SWITCH string( i WHEN 1 THEN THROW lcx( 1 ) ELSE `a` ).": [],
    "DATA(y) = SWITCH #( i WHEN 1 THEN 3 ELSE THROW lcx( 1 ) ).": ["int4"],

    // the other results take the type of the target
    "itab = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE VALUE #( ( 1 ) ) ).": ["table", "table"],
    "mix = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE VALUE #( a = 'a' ) ).": ["struct", "struct"],
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE CONV #( s ) ).": ["int4", "int4"],

    // other constructor expressions pass on the type of the target
    "i = CONV #( SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ) ).": ["int4", "int4"],
    "i = EXACT #( SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ) ).": ["int4", "int4"],
    "i = EXACT #( COND #( WHEN i = 1 THEN THROW lcx( 1 ) ELSE 3 ) ).": ["int4", "int4"],
    "i = COND #( WHEN i = 1 THEN SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ) ).": ["int4", "int4"],
    "i = REDUCE i( INIT z = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ) FOR w IN itab NEXT z = z + w ).": ["int4"],

    // positions with a known type
    "DO SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ) TIMES. ENDDO.": ["int4"],
    "DO COND #( WHEN i = 1 THEN THROW lcx( 1 ) ELSE 3 ) TIMES. ENDDO.": ["int4"],
    "READ TABLE itab INTO i INDEX SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ).": ["int4"],
    "s = repeat( val = s occ = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ) ).": ["int4"],
    "APPEND SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ) TO itab.": ["int4"],
    "i = itab[ SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ) ].": ["int4"],
    "<any> = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ).": ["int4"],
  };
  for (const code of Object.keys(valid)) {
    it(code, () => {
      expect(check(code)).to.deep.equal([]);
      expect(inferredTypes(code)).to.deep.equal(valid[code]);
    });
  }

  // a parameter of a generic type, # takes its type from the generic type if there is one for it
  const derived: {[method: string]: string} = {clike: "string", csequence: "string", xsequence: "xstring", numeric: "decfloat34",
    decfloat: "decfloat34", pack: "p8/0"};
  for (const method of Object.keys(derived)) {
    const result = method === "xsequence" ? "x2" : "i";
    for (const expression of [swit, cond]) {
      const code = `lcl=>${method}( ${expression("THROW lcx( 1 ) ELSE " + result)} ).`;
      it(`TYPE ${GENERIC[method]}, ${code}`, () => {
        expect(check(code)).to.deep.equal([]);
        expect(inferredTypes(code)).to.deep.equal([derived[method]]);
      });
    }
  }

  const message = (keyword: string) => `No type can be derived for "${keyword} #", its first result is a THROW`;

  const underivable = [
    "DATA(y) = $.",
    "FINAL(y) = $.",
    "WRITE $.",
    "s = |{ $ }|.",
    "i = $ + 1.",
    "i = 1 + $.",
    "i = - $.",
    "s = s && $.",
    "IF i = $. ENDIF.",
    "IF $ IS INITIAL. ENDIF.",
    "i = SWITCH #( $ WHEN 5 THEN 1 ).",
    ...["any", "data", "simple", "genc", "genn", "genx"].map(method => `lcl=>${method}( $ ).`),
  ];
  for (const template of underivable) {
    for (const [keyword, expression] of [["SWITCH", swit], ["COND", cond]] as const) {
      for (const results of ["THROW lcx( 1 ) ELSE i", "LET h = 1 IN THROW lcx( h ) ELSE i"]) {
        const code = template.replace("$", () => expression(results));
        it("error, " + code, () => {
          expect(check(code)).to.deep.equal([message(keyword)]);
        });
      }
    }
  }

  it("error, no result with a value", () => {
    expect(check("DATA(y) = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ).")).to.deep.equal([message("SWITCH")]);
    expect(check("DATA(y) = COND #( WHEN i = 1 THEN THROW lcx( 1 ) ).")).to.deep.equal([message("COND")]);
  });

  // everything in the expression is checked, once
  const invalid: {[code: string]: string} = {
    "i = SWITCH #( nope WHEN 1 THEN THROW lcx( 1 ) ELSE 3 ).": "nope",
    "i = SWITCH #( i WHEN nope THEN THROW lcx( 1 ) ELSE 3 ).": "nope",
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE nope ).": "nope",
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( nope ) ELSE 3 ).": "nope",
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( nope = 1 ) ELSE 3 ).": "nope",
    "i = SWITCH #( i WHEN 1 THEN THROW zcx_nope( ) ELSE 3 ).": "zcx_nope",
    "i = SWITCH #( i WHEN 1 THEN THROW lcx( ) ELSE 3 ).": "must be supplied",
    "i = SWITCH #( i WHEN i THEN THROW lcx( 1 ) ELSE 3 ).": "must be a literal or a constant",
    "i = SWITCH #( i WHEN 1 THEN LET h = 1 IN THROW lcx( h ) ELSE h ).": "\"h\" not found",
    "mix = SWITCH #( i WHEN 1 THEN THROW lcx( 1 ) ELSE VALUE #( nope = 1 ) ).": "nope",
  };
  for (const code of Object.keys(invalid)) {
    it("error, " + code, () => {
      const issues = check(code);
      expect(issues.filter(i => i.toLowerCase().includes(invalid[code])).length, issues.join()).to.equal(1);
    });
  }
});
