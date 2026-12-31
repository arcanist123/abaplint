import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runMulti, runProgram} from "./syntax";

// a structure of 8 characters, and others which are purely character-like or have a character-like start
const program = (code: string): string => `
REPORT zfoobar.
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c3 TYPE c LENGTH 3.
TYPES: BEGIN OF ty_g,
         c TYPE c LENGTH 4,
         d TYPE c LENGTH 4,
       END OF ty_g.
TYPES: BEGIN OF ty_h,
         a TYPE c LENGTH 2,
       END OF ty_h.
TYPES: BEGIN OF ty_f,
         a TYPE c LENGTH 4,
         i TYPE i,
       END OF ty_f.
DATA g TYPE ty_g.
DATA h TYPE ty_h.
DATA f TYPE ty_f.
DATA r TYPE REF TO ty_g.
DATA: BEGIN OF ndt,
        n TYPE n LENGTH 4,
        d TYPE d,
        t TYPE t,
      END OF ndt.
DATA: BEGIN OF nested,
        sub TYPE ty_g,
        b   TYPE c LENGTH 2,
      END OF nested.
DATA BEGIN OF inc.
DATA q TYPE c LENGTH 3.
INCLUDE TYPE ty_h AS grp.
DATA END OF inc.
DATA: BEGIN OF deep,
        g TYPE ty_g,
        s TYPE string,
      END OF deep.
DATA: BEGIN OF voided,
        a TYPE c LENGTH 4,
        b TYPE something_voided,
      END OF voided.
DATA: BEGIN OF unknown,
        a TYPE c LENGTH 4,
        b TYPE zsomething_unknown,
      END OF unknown.
DATA s TYPE string.
DATA i TYPE i.
DATA d TYPE d.
DATA x TYPE x LENGTH 2.
DATA u TYPE utclong.
DATA off TYPE i.
DATA wide TYPE c LENGTH 20.
DATA gt TYPE STANDARD TABLE OF ty_g WITH EMPTY KEY.
DATA ct TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
CONSTANTS one TYPE i VALUE 1.
CONSTANTS eight TYPE i VALUE 8.
FIELD-SYMBOLS <g> TYPE ty_g.
FIELD-SYMBOLS <f> TYPE ty_f.
FIELD-SYMBOLS <voided> LIKE voided.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <c> TYPE c.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS c IMPORTING p TYPE c.
    CLASS-METHODS c2 IMPORTING p TYPE ty_c2.
    CLASS-METHODS c3 IMPORTING p TYPE ty_c3.
    CLASS-METHODS str IMPORTING p TYPE string.
    CLASS-METHODS cseq IMPORTING p TYPE csequence.
    CLASS-METHODS clik IMPORTING p TYPE clike.
    CLASS-METHODS any IMPORTING p TYPE any.
    CLASS-METHODS struct IMPORTING p TYPE ty_g.
    CLASS-METHODS chg CHANGING p TYPE ty_c2.
    CLASS-METHODS chg_struct CHANGING p TYPE ty_g.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD c.
  ENDMETHOD.
  METHOD c2.
  ENDMETHOD.
  METHOD c3.
  ENDMETHOD.
  METHOD str.
  ENDMETHOD.
  METHOD cseq.
  ENDMETHOD.
  METHOD clik.
  ENDMETHOD.
  METHOD any.
  ENDMETHOD.
  METHOD struct.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
  METHOD chg_struct.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
${code}

FORM f2 USING p TYPE ty_c2.
ENDFORM.`;

function run(code: string): string[] {
  return runProgram(program(code)).map(i => i.getMessage());
}

function unparsed(code: string): string[] {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", program(code))).parse();
  const file = (reg.getFirstObject() as ABAPObject).getMainABAPFile()!;
  return file.getStatements().filter(s => s.get() instanceof Unknown).map(s => s.concatTokens());
}

describe("syntax.ts, substring of a structure with only character-like components", () => {

  // "$" is the structure
  const ok: string[] = [
    // operand of && and of a string template
    `s = $+1(2) && 'A'.`,
    `s = $(2) && 'A'.`,
    `s = $+0(2) && 'A'.`,
    `s = $+1 && 'A'.`,
    `s = $+1(*) && 'A'.`,
    `s = $+one(2) && 'A'.`,
    `s = $+off(2) && 'A'.`,
    `s = $+off(8) && 'A'.`,
    `s = $+off && 'A'.`,
    `s = $(off) && 'A'.`,
    `s = $+0(off) && 'A'.`,
    `s = $+1(off) && 'A'.`,
    `s = |{ $+1(2) }{ $(off) }|.`,
    // up to the last character
    `s = $+7(1).`,
    `s = $+7.`,
    `s = $(8).`,
    `s = $(eight).`,
    `s = $+0(*).`,
    // target
    `$+1(2) = 'A'.`,
    `$+1 = 'A'.`,
    `$+1(*) = 'A'.`,
    `$(8) = 'A'.`,
    `$(off) = 'A'.`,
    `$+1(2) = 5.`,
    `$+1(2) = x.`,
    `$+1(2) = u.`,
    `$+1(2) = h.`,
    `$+1(2) = f.`,
    `$+1(2) = s && 'A'.`,
    `$+1(2) = CONV #( 5 ).`,
    `$+1(2) = EXACT #( 'AB' ).`,
    `$+1(2) &&= 'A'.`,
    `CLEAR $+1(2).`,
    `CONCATENATE 'A' 'B' INTO $+1(2).`,
    `SPLIT s AT 'A' INTO $+1(2) s.`,
    `WRITE 'A' TO $+1(2).`,
    `READ TABLE ct INTO $+1(2) INDEX 1.`,
    // source
    `i = $+1(2).`,
    `i = $+1(2) + 1.`,
    `d = $+1(2).`,
    `x = $+1(2).`,
    `u = $+1(2).`,
    `h = $+1(2).`,
    `f = $+1(4).`,
    `g = COND #( WHEN i = 1 THEN $+1(2) ELSE g ).`,
    `s = COND #( WHEN i = 1 THEN $+1(2) ).`,
    `s = CONV string( $+1(2) ).`,
    `i = strlen( $+1(2) ).`,
    `s = to_upper( $+1(2) ).`,
    `CONCATENATE $+1(2) 'A' INTO s.`,
    `WRITE $+1(2).`,
    `MOVE $+1(2) TO s.`,
    `APPEND $+1(2) TO ct.`,
    `APPEND $+1(2) TO gt.`,
    `INSERT $+1(2) INTO TABLE ct.`,
    `ct = VALUE #( ( $+1(2) ) ).`,
    `gt = VALUE #( ( c = $+1(2) ) ).`,
    `READ TABLE gt WITH KEY c = $+1(2) TRANSPORTING NO FIELDS.`,
    `IF $+1(2) = 'AB' OR $+1(2) = 5 OR $+1(2) CO 'AB' OR $+1(2) IS INITIAL OR $+1(2) = f. ENDIF.`,
    // the type of an inline declaration
    `DATA(z) = $+1(2). z+1(1) = 'A'.`,
    `DATA(z) = $+1. z+6(1) = 'A'.`,
    // actual parameters
    `lcl=>c( $+1(2) ).`,
    `lcl=>c2( $+1(2) ).`,
    `lcl=>c2( $(off) ).`,
    `lcl=>cseq( $+1(2) ).`,
    `lcl=>clik( $+1(2) ).`,
    `lcl=>any( $+1(2) ).`,
    `lcl=>chg( CHANGING p = $+1(2) ).`,
    `PERFORM f2 USING $+1(2).`,
    `ASSIGN $+1(2) TO <any>.`,
    `ASSIGN $+1(2) TO <c>.`,
    `ASSIGN $+1(0) TO <any>.`,
    // the whole structure is the structure itself
    `DATA(z) = $(8). z-c = 'A'.`,
    `lcl=>struct( $(8) ).`,
    `ASSIGN $(8) TO <g>.`,
    `INSERT $(8) INTO TABLE gt.`,
    `g = CORRESPONDING #( $(8) ).`,
    `g = EXACT #( $(8) ).`,
    `$(8) = EXACT #( g ).`,
  ];

  const errors: string[] = [
    // outside of the structure
    `s = $+8(1).`,
    `s = $(9).`,
    `s = $+8.`,
    `s = $+7(2).`,
    `s = $+0(9).`,
    `s = $+eight(1).`,
    `s = $+off(9).`,
    `s = $+8(off).`,
    `s = $+9(*).`,
    `$+8(1) = 'A'.`,
    `$(9) = 'A'.`,
    `$+8 = 'A'.`,
    `$+7(2) = 'A'.`,
    `$+off(9) = 'A'.`,
    `CLEAR $+8(1).`,
    `ASSIGN $+8(1) TO <any>.`,
    `ASSIGN $+4(8) TO <any> RANGE wide.`,
    `ASSIGN $+off(9) TO <any>.`,
    `DATA(z) = $+1(2). z+2(1) = 'A'.`,
    `DATA(z) = $+1. z+7(1) = 'A'.`,
    // the length 0
    `s = $(0).`,
    `s = $+1(0).`,
    // the whole structure is the structure itself
    `s = $ && 'A'.`,
    `s = $(8) && 'A'.`,
    `s = $+0(8) && 'A'.`,
    `s = $+0 && 'A'.`,
    `s = $(*) && 'A'.`,
    `s = $+0(*) && 'A'.`,
    `s = |{ $(8) }|.`,
    `DATA(z) = $(8). s = z && 'A'.`,
    `f = $(8).`,
    `$(8) = EXACT #( 'ABCDEFGH' ).`,
    // a part is not the structure
    `f = $+1(5).`,
    `lcl=>c3( $+1(2) ).`,
    `lcl=>str( $+1(2) ).`,
    `lcl=>struct( $+1(2) ).`,
    `lcl=>struct( $(off) ).`,
    `lcl=>chg_struct( CHANGING p = $+1(2) ).`,
    `g = CORRESPONDING #( $+1(2) ).`,
    `h = EXACT #( $+1(2) ).`,
    `$+1(2) = EXACT #( h ).`,
  ];

  for (const operand of ["g", "<g>", "r->*", "nested-sub", "deep-g"]) {
    for (const code of ok.map(c => c.replace(/\$/g, operand))) {
      it("ok: " + code, () => {
        expect(unparsed(code)).to.deep.equal([]);
        expect(run(code)).to.deep.equal([]);
      });
    }
    for (const code of errors.map(c => c.replace(/\$/g, operand))) {
      it("error: " + code, () => {
        expect(unparsed(code)).to.deep.equal([]);
        expect(run(code).length).to.equal(1);
      });
    }
  }

  const okOther: string[] = [
    // n, d and t, a substructure and an include
    `s = ndt+3(9) && 'A'.`,
    `s = ndt+17(1).`,
    `s = nested+7(3) && 'A'.`,
    `s = inc+2(3) && 'A'.`,
    `s = inc-grp+1(1) && 'A'.`,
    // void or unknown components, the length is not known
    `s = voided+1(2) && 'A'.`,
    `s = voided+100(2).`,
    `s = <voided>+1(2) && 'A'.`,
    `s = <voided>(2) && 'A'.`,
    `voided+100(2) = 'A'.`,
    `lcl=>c2( voided+1(2) ).`,
    `unknown+100(2) = 'A'.`,
    `s = unknown(100) && 'A'.`,
    // followed by other components
    `s = f+1(2) && 'A'.`,
    `s = <f>+1(2) && 'A'.`,
    `s = <f>+1(3).`,
    // generic field symbols
    `s = <any>+100(200).`,
    `s = <c>+100(200).`,
  ];

  for (const code of okOther) {
    it("ok: " + code, () => {
      expect(unparsed(code)).to.deep.equal([]);
      expect(run(code)).to.deep.equal([]);
    });
  }

  const errorsOther: string[] = [
    `s = ndt+18(1).`,
    `s = ndt(18) && 'A'.`,
    `s = nested+10(1).`,
    `s = inc+5(1).`,
    `s = inc-grp+2(1).`,
    `s = <f>+3(2).`,
    `<f>+3(2) = 'A'.`,
  ];

  for (const code of errorsOther) {
    it("error: " + code, () => {
      expect(unparsed(code)).to.deep.equal([]);
      expect(run(code).length).to.equal(1);
    });
  }

  it("the message names the length of the structure", () => {
    expect(run("s = g+8(1).")).to.deep.equal(["Offset 8 is outside of the structure of length 8"]);
    expect(run("s = g(9).")).to.deep.equal(["Length 9 is outside of the structure of length 8"]);
  });

  it("dictionary structure", () => {
    const field = (name: string, length: string) => `
    <DD03P>
     <FIELDNAME>${name}</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>${length}</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>`;
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZCHARS</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>chars</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>${field("AAA", "000004")}${field("BBB", "000004")}
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const messages = (code: string) => runMulti([
      {filename: "zchars.tabl.xml", contents: xml},
      {filename: "zfoobar.prog.abap", contents: `REPORT zfoobar.\nDATA g TYPE zchars.\nDATA s TYPE string.\n${code}`},
    ]).map(i => i.getMessage());
    expect(messages("s = g+3(2) && 'A'.")).to.deep.equal([]);
    expect(messages("s = g+7(2).").length).to.equal(1);
  });
});
