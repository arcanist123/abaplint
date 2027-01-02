import {expect} from "chai";
import {runMulti, runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty_s, k TYPE c LENGTH 4, m TYPE c LENGTH 4, END OF ty_s.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA cs TYPE ty_s.
    DATA is TYPE ty_s.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA s TYPE ty_s.
DATA: BEGIN OF a,
        x TYPE c LENGTH 20,
        s TYPE ty_s,
        BEGIN OF u,
          t TYPE ty_s,
        END OF u,
      END OF a.
DATA: BEGIN OF d-e, k TYPE c LENGTH 4, m TYPE c LENGTH 4, END OF d-e.
DATA: BEGIN OF mixed, k TYPE c LENGTH 4, i TYPE i, END OF mixed.
DATA: BEGIN OF long, k TYPE c LENGTH 4, i TYPE i, m TYPE c LENGTH 4, END OF long.
DATA: BEGIN OF text, t TYPE c LENGTH 50, END OF text.
DATA c TYPE c LENGTH 200.
DATA num TYPE n LENGTH 20.
DATA int TYPE i.
DATA hex TYPE x LENGTH 20.
DATA off TYPE i.
DATA head TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY WITH HEADER LINE.
DATA tab TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY.
DATA texts LIKE STANDARD TABLE OF text WITH DEFAULT KEY.
DATA ref TYPE REF TO ty_s.
DATA obj TYPE REF TO lcl.
FIELD-SYMBOLS <g> TYPE ty_s.
FIELD-SYMBOLS <h> LIKE a.
FIELD-SYMBOLS <any> TYPE any.
`;

function messages(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

describe("syntax, FIELD-SYMBOLS STRUCTURE, the data object behind DEFAULT", () => {
  for (const dobj of ["s", "a-s", "a-u-t", "a-x", "d-e", "<g>", "<h>-s", "<any>", "head", "ref->*", "obj->is", "lcl=>cs", "c+2(8)",
    "c+off(8)", "a-x+2(8)", "<any>(8)", "'ABCDEFGH'", "'ABCD' & 'EFGH'", "'ABCDEFGH'(001)", "text-001", "sy-uname", "!s", "!a-s"]) {
    it("ok, " + dobj, () => {
      expect(messages(`FIELD-SYMBOLS <f> STRUCTURE s DEFAULT ${dobj}.\n<f>-k = 'A'.`)).to.deep.equal([]);
    });
  }

  it("ok, chained", () => {
    expect(messages(`FIELD-SYMBOLS: <f> STRUCTURE s DEFAULT a-s, <i> STRUCTURE s DEFAULT a-u-t.
<f>-k = 'A'.
<i>-k = 'A'.`)).to.deep.equal([]);
  });

  it("ok, in a macro", () => {
    expect(messages(`DEFINE declare.
  FIELD-SYMBOLS <&1> STRUCTURE &2 DEFAULT &3.
END-OF-DEFINITION.
declare f s a-s.
<f>-k = 'A'.`)).to.deep.equal([]);
  });

  for (const [dobj, message] of [
    ["nope", `"nope" not found, findTop`],
    ["a-nope", `Component "nope" not found in structure`],
    ["12345678", `FIELD-SYMBOLS, "12345678" is not possible behind DEFAULT`],
    ["tab[ 1 ]", `FIELD-SYMBOLS, "tab[ 1 ]" is not possible behind DEFAULT`],
    ["tab[]", `FIELD-SYMBOLS, "tab[]" is not possible behind DEFAULT`],
  ]) {
    it("error, " + dobj, () => {
      expect(messages(`FIELD-SYMBOLS <f> STRUCTURE s DEFAULT ${dobj}.`)).to.deep.equal([message]);
    });
  }
});

describe("syntax, FIELD-SYMBOLS STRUCTURE, the type of the field symbol", () => {
  for (const structure of ["s", "a-s", "a-u-t", "d-e", "<g>", "<h>-s", "head", "ref->*", "obj->is", "lcl=>cs", "!s"]) {
    it("STRUCTURE " + structure, () => {
      const declaration = `FIELD-SYMBOLS <f> STRUCTURE ${structure} DEFAULT c.\n`;
      expect(messages(declaration + "<f>-k = 'A'.")).to.deep.equal([]);
      expect(messages(declaration + "<f>-nope = 'A'.")).to.deep.equal([`Component "nope" not found in structure`]);
    });
  }

  it("the data object is used, not a type with the same name", () => {
    expect(messages(`TYPES: BEGIN OF both, other TYPE c LENGTH 4, END OF both.
DATA both TYPE ty_s.
FIELD-SYMBOLS <f> STRUCTURE both DEFAULT c.
<f>-k = 'A'.`)).to.deep.equal([]);
  });

  for (const structure of ["c(8)", "s(4)", "<g>-k", "ref->k", "head[]", "tab[ 1 ]"]) {
    it("error, STRUCTURE " + structure, () => {
      expect(messages(`FIELD-SYMBOLS <f> STRUCTURE ${structure} DEFAULT c.`)).to.deep.equal([
        `FIELD-SYMBOLS, "${structure}" is not possible behind STRUCTURE`]);
    });
  }

  it("a structure of the dictionary, ASSIGN of a longer character field", () => {
    const tabl = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V><TABNAME>ZTAB</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>INTTAB</TABCLASS></DD02V>
   <DD03P_TABLE>
    <DD03P><FIELDNAME>K</FIELDNAME><INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG></DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const find = (abap: string) => runMulti([
      {filename: "ztab.tabl.xml", contents: tabl},
      {filename: "zfoobar.prog.abap", contents: `DATA c TYPE c LENGTH 200.
FIELD-SYMBOLS <f> STRUCTURE ztab DEFAULT c.
` + abap}]).map(i => i.getMessage());
    expect(find("ASSIGN c TO <f>.\nWRITE <f>-k.")).to.deep.equal([]);
    expect(find("WRITE <f>-nope.")).to.deep.equal([`Component "nope" not found in structure`]);
  });
});

describe("syntax, FIELD-SYMBOLS STRUCTURE, ASSIGN casts to the structure", () => {
  const text = "FIELD-SYMBOLS <f> STRUCTURE s DEFAULT s.\n";
  const mixed = "FIELD-SYMBOLS <f> STRUCTURE mixed DEFAULT mixed.\n";

  for (const source of ["s", "c", "num", "text", "head", "<any>", "<g>", "ref->*", "c+2(8)"]) {
    it("ok, character-like structure, " + source, () => {
      expect(messages(text + `ASSIGN ${source} TO <f>.`)).to.deep.equal([]);
    });
  }

  for (const source of ["long", "int", "hex", "texts[ 1 ]"]) {
    it("error, character-like structure, " + source, () => {
      expect(messages(text + `ASSIGN ${source} TO <f>.`).join()).to.contain("of field symbol \"<f>\"");
    });
  }

  for (const source of ["mixed", "long", "<any>"]) {
    it("ok, structure with a number, " + source, () => {
      expect(messages(mixed + `ASSIGN ${source} TO <f>.`)).to.deep.equal([]);
    });
  }

  for (const source of ["c", "num", "text", "hex"]) {
    it("error, structure with a number, " + source, () => {
      expect(messages(mixed + `ASSIGN ${source} TO <f>.`).join()).to.contain("of field symbol \"<f>\"");
    });
  }

  it("ASSIGNING does not cast, the row has to fit", () => {
    expect(messages(text + "READ TABLE tab ASSIGNING <f> INDEX 1.")).to.deep.equal([]);
    expect(messages(text + "READ TABLE texts ASSIGNING <f> INDEX 1.").join()).to.contain("of field symbol \"<f>\"");
  });

  it("LIKE the field symbol is a normal typing, ASSIGN does not cast", () => {
    expect(messages(text + "FIELD-SYMBOLS <k> LIKE <f>.\nASSIGN s TO <k>.")).to.deep.equal([]);
    expect(messages(text + "FIELD-SYMBOLS <k> LIKE <f>.\nASSIGN c TO <k>.").join()).to.contain("of field symbol \"<k>\"");
  });
});
