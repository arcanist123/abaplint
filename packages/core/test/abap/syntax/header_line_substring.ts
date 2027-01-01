import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./syntax";

const program = (code: string): string => `
REPORT zfoobar.
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c8 TYPE c LENGTH 8.
TYPES ty_n6 TYPE n LENGTH 6.
TYPES ty_x4 TYPE x LENGTH 4.
TYPES: BEGIN OF ty_g,
         a TYPE c LENGTH 4,
         d TYPE c LENGTH 4,
       END OF ty_g.
TYPES: BEGIN OF ty_mixed,
         a TYPE c LENGTH 4,
         i TYPE i,
       END OF ty_mixed.
TYPES: BEGIN OF ty_deep,
         a TYPE c LENGTH 4,
         s TYPE string,
       END OF ty_deep.
TYPES: BEGIN OF ty_int,
         i TYPE i,
         a TYPE c LENGTH 4,
       END OF ty_int.
TYPES: BEGIN OF ty_void,
         a TYPE c LENGTH 4,
         v TYPE something_voided,
       END OF ty_void.
TYPES ty_t TYPE STANDARD TABLE OF ty_c8 WITH DEFAULT KEY.
DATA hc TYPE STANDARD TABLE OF ty_c8 WITH HEADER LINE.
DATA hg TYPE STANDARD TABLE OF ty_g WITH HEADER LINE.
DATA hm TYPE STANDARD TABLE OF ty_mixed WITH HEADER LINE.
DATA hdeep TYPE STANDARD TABLE OF ty_deep WITH HEADER LINE.
DATA hint TYPE STANDARD TABLE OF ty_int WITH HEADER LINE.
DATA hvoid TYPE STANDARD TABLE OF something_voided WITH HEADER LINE.
DATA hpart TYPE STANDARD TABLE OF ty_void WITH HEADER LINE.
DATA hn TYPE STANDARD TABLE OF ty_n6 WITH HEADER LINE.
DATA hd TYPE STANDARD TABLE OF d WITH HEADER LINE.
DATA ht TYPE STANDARD TABLE OF t WITH HEADER LINE.
DATA hx TYPE STANDARD TABLE OF ty_x4 WITH HEADER LINE.
DATA hs TYPE STANDARD TABLE OF string WITH HEADER LINE.
DATA hi TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA hr TYPE STANDARD TABLE OF REF TO i WITH HEADER LINE.
DATA hu TYPE STANDARD TABLE OF utclong WITH HEADER LINE.
DATA hsort TYPE SORTED TABLE OF ty_c8 WITH UNIQUE KEY table_line WITH HEADER LINE.
DATA hhash TYPE HASHED TABLE OF ty_c8 WITH UNIQUE KEY table_line WITH HEADER LINE.
DATA occ TYPE ty_c8 OCCURS 0 WITH HEADER LINE.
DATA: BEGIN OF bocc OCCURS 0,
        a TYPE c LENGTH 4,
        b TYPE c LENGTH 4,
      END OF bocc.
DATA c8 TYPE ty_c8.
DATA c2 TYPE ty_c2.
DATA likeh LIKE hc.
DATA nohead TYPE ty_t.
DATA t2 TYPE STANDARD TABLE OF ty_c2 WITH DEFAULT KEY.
RANGES ra FOR c8.
SELECT-OPTIONS so FOR c8.
SELECT-OPTIONS so2 FOR hc+1(2).
DATA g TYPE ty_g.
DATA m TYPE ty_mixed.
DATA s TYPE string.
DATA xs TYPE xstring.
DATA u TYPE utclong.
DATA i TYPE i.
DATA off TYPE i.
DATA len TYPE i.
CONSTANTS nine TYPE i VALUE 9.
FIELD-SYMBOLS <any> TYPE any.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS imp IMPORTING p TYPE ty_c2.
    CLASS-METHODS any IMPORTING p TYPE any.
    CLASS-METHODS tab IMPORTING p TYPE ANY TABLE.
    CLASS-METHODS exp EXPORTING p TYPE ty_c2.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD imp.
  ENDMETHOD.
  METHOD any.
  ENDMETHOD.
  METHOD tab.
  ENDMETHOD.
  METHOD exp.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
${code}

FORM f2 USING p TYPE ty_c2.
ENDFORM.
FORM f8 USING p TYPE ty_c8.
ENDFORM.`;

function unparsed(code: string): string[] {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", program(code))).parse();
  const file = (reg.getFirstObject() as ABAPObject).getMainABAPFile()!;
  return file.getStatements().filter(s => s.get() instanceof Unknown).map(s => s.concatTokens());
}

describe("syntax.ts, an offset or length behind a table with a header line is a substring of the header line", () => {

  const ok: string[] = [
    // source and target, a character field
    `s = to_upper( hc+1(2) ).`,
    `s = to_upper( hg+1(2) ).`,
    `s = to_upper( hm+1(2) ).`,
    `u = hc+1(2).`,
    `hc+1(2) = u.`,
    `hg+1(2) = u.`,
    `hm+1(2) = 'A'.`,
    `m = hc+1(2).`,
    `hm+1(2) = m.`,
    `g = hg+1(2).`,
    // the whole header line
    `s = hc(*).`,
    `g = hg(8).`,
    `hg(8) = g.`,
    `i = hi(4).`,
    `u = hu(8).`,
    // offset without a length, variables
    `s = hc+1.`,
    `s = hc+7.`,
    `s = hc+1(*).`,
    `s = hg+1(*).`,
    `s = hc+off(1).`,
    `s = hc+1(len).`,
    `s = hc+off(9).`,
    // other row types
    `s = hn+1(2).`,
    `hn+1(2) = '12'.`,
    `s = hd+4(2).`,
    `hd+4(2) = '12'.`,
    `s = ht(2).`,
    `xs = hx+1(2).`,
    `hx+1(1) = 'FF'.`,
    `s = hs+1(2).`,
    // other kinds of tables
    `s = hsort+1(2).`,
    `u = hhash+1(2).`,
    `u = occ+1(2).`,
    `u = bocc+1(2).`,
    `s = bocc-a+1(2).`,
    `s = ra+3(5).`,
    `s = ra+18(1).`,
    `ra+1(2) = 'EQ'.`,
    `u = ra-low+1(2).`,
    `u = so+3(5).`,
    `s = so-low+1(2).`,
    `s = so2-low+1(1).`,
    // LIKE a table with a header line is the header line
    `u = likeh+1(2).`,
    // positions
    `lcl=>imp( hc+1(2) ).`,
    `lcl=>imp( hg+1(2) ).`,
    `lcl=>any( hc+1(2) ).`,
    `lcl=>exp( IMPORTING p = hc+1(2) ).`,
    `lcl=>exp( IMPORTING p = hg+1(2) ).`,
    `PERFORM f2 USING hc+1(2).`,
    `PERFORM f8 USING hc(8).`,
    `s = |{ hg+1(2) }| && hm+1(2).`,
    `i = hc+1(2) + 1.`,
    `IF hc+1(2) = 'AB' AND hg+1(2) = 'AB' AND hc+1(2) IN ra.\nENDIF.`,
    `WRITE hc+1(2).`,
    `WRITE 'AB' TO hc+1(2).`,
    `CONCATENATE hc+1(2) hg+1(2) INTO hc+1(2).`,
    `SPLIT s AT 'A' INTO hc+1(2) hg+1(2).`,
    `TRANSLATE hg+1(2) TO UPPER CASE.`,
    `CLEAR hg+1(2).`,
    `MOVE hc+1(2) TO s.`,
    `APPEND hc+1(2) TO t2.`,
    `READ TABLE nohead INTO hc+1(2) INDEX 1.`,
    `LOOP AT nohead INTO hc+1(2).\nENDLOOP.`,
    `ASSIGN hc+1(2) TO <any>.`,
    `SET BIT 1 OF hx+1(1).`,
    `c2 = EXACT #( hc+1(2) ).`,
    // inline declarations
    `DATA(z) = hc+1(2).\nc2 = z.\nz+1(1) = 'A'.`,
    `DATA(z) = hg+1(2).\nz+1(1) = 'A'.`,
    `DATA(z) = hc+1.\nz+6(1) = 'A'.`,
    `DATA(z) = hg(8).\nz-a = 'A'.`,
    `DATA(z) = hd+4(2).\nz+1(1) = '1'.`,
    // the type of the row is not known
    `s = hvoid+1(2).`,
    `hvoid+99(2) = 'A'.`,
    `DATA(z) = hvoid+1(2).`,
    `u = hpart+99(2).`,
    `hpart+99(2) = 'A'.`,
    `DATA(z) = hpart+1(2).`,
    // without an offset or length nothing changes
    `LOOP AT hc.\nENDLOOP.`,
    `LOOP AT hc INTO c8 WHERE table_line = hc+1(2).\nENDLOOP.`,
    `lcl=>tab( hc[] ).`,
    `hc[] = nohead.`,
    `hc = 'A'.`,
    `s = hg-a.`,
    `i = lines( hc ).`,
    // parameters of a FORM
    `FORM foo TABLES p STRUCTURE g.\n  u = p+1(2).\n  p+1(2) = u.\n  s = p+7(1).\nENDFORM.`,
    `FORM foo TABLES p TYPE ty_t.\n  u = p+1(2).\n  p+1(2) = u.\n  s = p+7(1).\nENDFORM.`,
    `FORM foo TABLES p TYPE STANDARD TABLE.\n  u = p+1(2).\n  p+1(2) = u.\n  s = to_upper( p+900(2) ).\nENDFORM.`,
    `FORM foo TABLES p.\n  u = p+1(2).\n  p+1(2) = u.\n  s = to_upper( p+900(2) ).\nENDFORM.`,
    `FORM foo USING p LIKE hc.\n  u = p+1(2).\nENDFORM.`,
  ];

  for (const code of ok) {
    it("valid, " + code.replace(/\n/g, " "), () => {
      expect(unparsed(code)).to.deep.equal([]);
      expect(runProgram(program(code)).map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }

  const field8 = "Offset 8 is outside the field of length 8";
  const structure8 = "Offset 8 is outside of the structure of length 8";
  const incompatible = "Incompatible types";
  const noStructure = `CORRESPONDING, "hg+1(2)" is not a structure or an internal table`;
  const error: {code: string, message: string}[] = [
    // outside of the header line
    {code: `s = hc+8(1).`, message: field8},
    {code: `hc+8(1) = 'A'.`, message: field8},
    {code: `s = hc+8.`, message: field8},
    {code: `s = hc+nine(1).`, message: "Offset 9 is outside the field of length 8"},
    {code: `hc+7(2) = 'A'.`, message: "Length 2 exceeds the remaining length 1 of the field"},
    {code: `s = hc(9).`, message: "Length 9 exceeds the remaining length 8 of the field"},
    {code: `s = hc(0).`, message: "Substring length must be greater than 0"},
    {code: `s = hg+8(1).`, message: structure8},
    {code: `hg+8(1) = 'A'.`, message: structure8},
    {code: `s = hm+4(1).`, message: "Offset 4 exceeds the character-like initial part of length 4 of the structure"},
    {code: `s = hm+1.`, message: "Offset 1 exceeds the character-like initial part of length 4 of the structure"},
    {code: `hm(5) = 'A'.`, message: "Length 5 exceeds the character-like initial part of length 4 of the structure"},
    {code: `s = hn+6(1).`, message: "Offset 6 is outside the field of length 6"},
    {code: `s = hd+8(1).`, message: field8},
    {code: `s = ht(7).`, message: "Length 7 exceeds the remaining length 6 of the field"},
    {code: `hx+4(1) = 'FF'.`, message: "Offset 4 is outside the field of length 4"},
    {code: `s = hsort+8(1).`, message: field8},
    {code: `s = hhash+8(1).`, message: field8},
    {code: `s = occ+8(1).`, message: field8},
    {code: `s = bocc+8(1).`, message: structure8},
    {code: `s = ra+19(1).`, message: "Offset 19 is outside of the structure of length 19"},
    {code: `s = so+19(1).`, message: "Offset 19 is outside of the structure of length 19"},
    {code: `s = so2-low+2(1).`, message: "Offset 2 is outside the field of length 2"},
    {code: `SELECT-OPTIONS sx FOR hc+8(1).`, message: field8},
    {code: `lcl=>any( hc+8(1) ).`, message: field8},
    {code: `WRITE hc+8(1).`, message: field8},
    {code: `ASSIGN hc+8(1) TO <any>.`, message: field8},
    {code: `ASSIGN hg+8(1) TO <any>.`, message: structure8},
    {code: `FORM foo TABLES p STRUCTURE g.\n  s = p+8(1).\nENDFORM.`, message: structure8},
    {code: `FORM foo TABLES p TYPE ty_t.\n  p+8(1) = 'A'.\nENDFORM.`, message: field8},
    // a row that has no substrings
    {code: `s = hi+1(1).`, message: `Field type "I" does not permit substrings to be accessed`},
    {code: `s = hu+1(2).`, message: `Field type "utclong" does not permit substrings to be accessed`},
    {code: `hs+1(2) = 'AB'.`, message: "xstring/string offset/length in writer position not possible"},
    {code: `s = hdeep+1(2).`, message: incompatible},
    {code: `hdeep+1(2) = 'A'.`, message: incompatible},
    {code: `s = hint+1(2).`, message: incompatible},
    {code: `s = hr+1(1).`, message: incompatible},
    // the substring is a field, no table and no structure
    {code: `DATA(z) = hc+1(2).\nz+2(1) = 'A'.`, message: "Offset 2 is outside the field of length 2"},
    {code: `DATA(z) = hc+1.\nz+7(1) = 'A'.`, message: "Offset 7 is outside the field of length 7"},
    {code: `nohead = hc+1(2).`, message: incompatible},
    {code: `lcl=>tab( hc+1(2) ).`, message: "Method parameter type not compatible"},
    {code: `LOOP AT hc+1(2).\nENDLOOP.`, message: "Loop, not a table type"},
    {code: `SORT hc+1(2).`, message: "SORT, must be a internal table"},
    {code: `APPEND s TO hc+1(2).`, message: "Append, target not a table type (CharacterType)"},
    {code: `IF c8 IN ra+1(2).\nENDIF.`, message: `"RA+1(2)" is not an internal table, IN expects a ranges table`},
    {code: `MOVE-CORRESPONDING hg+1(2) TO g.`, message: noStructure},
    {code: `MOVE-CORRESPONDING g TO hg+1(2).`, message: noStructure},
    {code: `g = CORRESPONDING #( hg+1(2) ).`, message: noStructure},
    // the whole of the header line is the structure
    {code: `PERFORM f8 USING hg(8).`, message: "PERFORM parameter type not compatible, p"},
    // no header line
    {code: `s = nohead+1(2).`, message: incompatible},
    {code: `nohead+1(2) = 'AB'.`, message: incompatible},
    {code: `s = hc[]+1(2).`, message: incompatible},
  ];

  for (const {code, message} of error) {
    it("error, " + code.replace(/\n/g, " "), () => {
      expect(unparsed(code)).to.deep.equal([]);
      expect(runProgram(program(code)).map(issue => issue.getMessage())).to.deep.equal([message]);
    });
  }

});
