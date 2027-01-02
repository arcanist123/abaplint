import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, the length of a literal with a text symbol is not known statically", () => {
  const program = (statement: string): string => `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES: BEGIN OF ty_mix,
         a TYPE c LENGTH 2,
         b TYPE i,
       END OF ty_mix.
TYPES: BEGIN OF ty_nested,
         m TYPE ty_mix,
         b TYPE i,
       END OF ty_nested.
TYPES: BEGIN OF ty_num,
         a TYPE n LENGTH 2,
         b TYPE i,
       END OF ty_num.
TYPES: BEGIN OF ty_text,
         a TYPE c LENGTH 2,
         b TYPE c LENGTH 2,
       END OF ty_text.
TYPES: BEGIN OF ty_int,
         b TYPE i,
         a TYPE c LENGTH 2,
       END OF ty_int.
TYPES: BEGIN OF ty_deep,
         a TYPE c LENGTH 2,
         b TYPE string,
       END OF ty_deep.
TYPES: BEGIN OF ty_ref,
         a TYPE c LENGTH 2,
         b TYPE REF TO data,
       END OF ty_ref.
TYPES: BEGIN OF ty_all,
         m TYPE ty_mix,
         i TYPE ty_int,
         t TYPE ty_c2,
       END OF ty_all.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS changed EXPORTING VALUE(p) TYPE ty_c2.
    METHODS constructor IMPORTING p TYPE ty_c2.
    METHODS go.
    CLASS-METHODS c2 IMPORTING p TYPE ty_c2 RETURNING VALUE(r) TYPE i.
    CLASS-METHODS c4 IMPORTING p TYPE ty_c4.
    CLASS-METHODS mix IMPORTING p TYPE ty_mix.
    CLASS-METHODS str IMPORTING p TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD go.
    RAISE EVENT changed EXPORTING p = 'abc'(002).
  ENDMETHOD.
  METHOD c2.
  ENDMETHOD.
  METHOD c4.
  ENDMETHOD.
  METHOD mix.
  ENDMETHOD.
  METHOD str.
  ENDMETHOD.
ENDCLASS.
DATA c2 TYPE ty_c2.
DATA int TYPE i.
DATA mix TYPE ty_mix.
DATA nested TYPE ty_nested.
DATA num TYPE ty_num.
DATA text TYPE ty_text.
DATA istruct TYPE ty_int.
DATA deep TYPE ty_deep.
DATA refs TYPE ty_ref.
DATA all TYPE ty_all.
DATA ref TYPE REF TO data.
DATA obj TYPE REF TO lcl.
DATA c2s TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
DATA c4s TYPE STANDARD TABLE OF ty_c4 WITH EMPTY KEY.
DATA c2_sorted TYPE SORTED TABLE OF ty_c2 WITH UNIQUE KEY table_line.
DATA c4_hashed TYPE HASHED TABLE OF ty_c4 WITH UNIQUE KEY table_line.
DATA strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA mixes TYPE STANDARD TABLE OF ty_mix WITH DEFAULT KEY.
DATA nums TYPE STANDARD TABLE OF ty_num WITH DEFAULT KEY.
DATA texts TYPE STANDARD TABLE OF ty_text WITH DEFAULT KEY.
DATA istructs TYPE STANDARD TABLE OF ty_int WITH DEFAULT KEY.
DATA alls TYPE STANDARD TABLE OF ty_all WITH EMPTY KEY.
FORM c2 USING p TYPE ty_c2.
ENDFORM.
FORM mix USING p TYPE ty_mix.
ENDFORM.
FORM istruct USING p TYPE ty_int.
ENDFORM.
START-OF-SELECTION.
  ${statement}`;

  const messages = (statement: string): string[] => runProgram(program(statement)).map(i => i.getMessage());

  const valid = [
    `mix = 'abc'(002).`,
    `mix = 'abc'(a01).`,
    `mix = ''(002).`,
    `mix = 'a' & 'bc'(002).`,
    `mix = ( 'abc'(002) ).`,
    `mix = text-002.`,
    `nested = 'abc'(002).`,
    `num = 'abc'(002).`,
    `text = 'abcde'(002).`,
    `MOVE 'abc'(002) TO mix.`,
    `mix = CONV ty_mix( 'abc'(002) ).`,
    `mix = CONV #( 'abc'(002) ).`,
    `mix = COND #( WHEN int = 1 THEN 'abc'(002) ).`,
    `all = VALUE #( m = 'abc'(002) ).`,
    `APPEND 'abc'(002) TO mixes.`,
    `INSERT 'abc'(002) INTO mixes INDEX 1.`,
    `INSERT 'abc'(002) INTO TABLE c2s.`,
    `INSERT 'abc'(002) INTO TABLE c4s.`,
    `INSERT 'a' & 'bc'(002) INTO TABLE c4s.`,
    `INSERT ''(002) INTO TABLE c4s.`,
    `INSERT 'abc'(002) INTO TABLE c2_sorted.`,
    `INSERT text-002 INTO TABLE c4s.`,
    `READ TABLE c2s FROM 'abc'(002) TRANSPORTING NO FIELDS.`,
    `c2_sorted = VALUE #( ( 'abc'(002) ) ).`,
    `c4_hashed = VALUE #( ( 'abc'(002) ) ).`,
    `IF mix = 'abc'(002). ENDIF.`,
    `IF 'abc'(002) <> mix. ENDIF.`,
    `int = xsdbool( mix = 'abc'(002) ).`,
    `READ TABLE alls WITH KEY m = 'abc'(002) INTO all.`,
    `READ TABLE mixes WITH KEY table_line = 'abc'(002) INTO mix.`,
    `lcl=>c2( 'abc'(002) ).`,
    `lcl=>c2( p = 'abc'(002) ).`,
    `lcl=>c2( 'a' & 'bc'(002) ).`,
    `lcl=>c4( 'abc'(002) ).`,
    `CALL METHOD lcl=>c2 EXPORTING p = 'abc'(002).`,
    `obj = NEW lcl( 'abc'(002) ).`,
    `CREATE OBJECT obj EXPORTING p = 'abc'(002).`,
    `PERFORM c2 USING 'abc'(002).`,
    `PERFORM mix USING 'abc'(002).`,
    `PERFORM istruct USING 'abc'(002).`,
  ];
  for (const statement of valid) {
    it(`no issue: ${statement}`, () => {
      expect(messages(statement)).to.deep.equal([]);
    });
  }

  const invalid = [
    // without a text symbol the length is the one of the literal
    [`mix = 'abc'.`, "Incompatible types"],
    [`mix = CONV #( 'abc' ).`, "CONV: Types not compatible"],
    [`APPEND 'abc' TO mixes.`, "Incompatible types"],
    [`INSERT 'abc' INTO mixes INDEX 1.`, "Types not compatible"],
    [`INSERT 'abc' INTO TABLE c2s.`, "Types not compatible"],
    [`INSERT 'abc' INTO TABLE c4s.`, "Types not compatible"],
    [`c2_sorted = VALUE #( ( 'abc' ) ).`, "not compatible with row type c LENGTH 2"],
    [`IF mix = 'abc'. ENDIF.`, "Incompatible types for comparison"],
    [`READ TABLE alls WITH KEY m = 'abc' INTO all.`, "incompatible types"],
    [`lcl=>c2( 'abc' ).`, "Method parameter type not compatible"],
    [`PERFORM c2 USING 'abc'.`, "PERFORM parameter type not compatible"],
    // no character-like start, or not flat
    [`istruct = 'abc'(002).`, "Incompatible types"],
    [`istruct = 'a'(002).`, "Incompatible types"],
    [`deep = 'abc'(002).`, "Incompatible types"],
    [`refs = 'abc'(002).`, "Incompatible types"],
    [`ref = 'abc'(002).`, "Incompatible types"],
    [`mixes = 'abc'(002).`, "Incompatible types"],
    [`istruct = CONV #( 'abc'(002) ).`, "CONV: Types not compatible"],
    [`APPEND 'abc'(002) TO istructs.`, "Incompatible types"],
    [`IF istruct = 'abc'(002). ENDIF.`, "Incompatible types for comparison"],
    [`READ TABLE alls WITH KEY i = 'abc'(002) INTO all.`, "incompatible types"],
    // the work area is not converted
    [`INSERT 'abc'(002) INTO TABLE mixes.`, "Types not compatible"],
    [`INSERT 'a'(002) INTO TABLE mixes.`, "Types not compatible"],
    [`INSERT 'abc'(002) INTO TABLE nums.`, "Types not compatible"],
    [`INSERT 'abc'(002) INTO TABLE texts.`, "Types not compatible"],
    [`INSERT 'abc'(002) INTO TABLE strings.`, "Types not compatible"],
    [`READ TABLE mixes FROM 'abc'(002) TRANSPORTING NO FIELDS.`, "FROM must be compatible"],
    [`READ TABLE texts FROM 'abc'(002) TRANSPORTING NO FIELDS.`, "FROM must be compatible"],
    [`lcl=>mix( 'abc'(002) ).`, "Method parameter type not compatible"],
    [`lcl=>str( 'abc'(002) ).`, "not type-compatible with a STRING parameter"],
    // the type is the one of the first operand
    [`DATA(z) = COND #( WHEN int = 1 THEN 'abc' ELSE 'abcd'(002) ). mix = z.`, "Incompatible types"],
  ];
  for (const [statement, message] of invalid) {
    it(`issue: ${statement}`, () => {
      const found = messages(statement);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain(message);
    });
  }
});
