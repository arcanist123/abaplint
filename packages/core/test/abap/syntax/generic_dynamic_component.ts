import {expect} from "chai";
import {runProgram} from "./syntax";

const unknownName = `"nope" not found, findTop`;

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_row,
         field TYPE i,
         ref   TYPE REF TO data,
       END OF ty_row.
CONSTANTS const TYPE string VALUE 'FIELD'.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS read IMPORTING val TYPE any.
    CLASS-METHODS change CHANGING val TYPE any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD read.
  ENDMETHOD.
  METHOD change.
  ENDMETHOD.
ENDCLASS.
DATA row TYPE ty_row.
DATA int TYPE i.
DATA str TYPE string.
DATA hex TYPE x LENGTH 4.
DATA name TYPE string.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA dref TYPE REF TO data.
DATA oref TYPE REF TO lcl.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <target> TYPE any.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <csequence> TYPE csequence.
FIELD-SYMBOLS <xsequence> TYPE xsequence.
FIELD-SYMBOLS <numeric> TYPE numeric.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <int> TYPE i.
FIELD-SYMBOLS <ref> TYPE REF TO data.
FIELD-SYMBOLS <anytab> TYPE ANY TABLE.
FIELD-SYMBOLS <index> TYPE INDEX TABLE.
START-OF-SELECTION.
  PERFORM foo TABLES ints USING int int int int int CHANGING int int.
FORM foo TABLES tab USING untyped pany TYPE any pdata TYPE data VALUE(pvalue) TYPE any psimple TYPE simple
    CHANGING cany TYPE any cuntyped.
ASSIGN <any> TO FIELD-SYMBOL(<inline>).
ASSIGN COMPONENT 1 OF STRUCTURE row TO FIELD-SYMBOL(<component>).
${statement}
ENDFORM.`;
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax.ts, a dynamic component of generic data, <any>-(name)", () => {

  const generic = ["<any>", "<data>", "<inline>", "<component>", "untyped", "pany", "pdata", "pvalue", "cany", "cuntyped", "<index>[ 1 ]"];
  for (const field of generic) {
    it("fine, the component is found at runtime: " + field, () => {
      expect(run(`hex = ${field}-('FIELD').`)).to.deep.equal([]);
      expect(run(`${field}-('FIELD') = hex.`)).to.deep.equal([]);
      expect(run(`CLEAR ${field}-(name).`)).to.deep.equal([]);
      expect(run(`ASSIGN ${field}-(1) TO <target>.`)).to.deep.equal([]);
    });

    it("error, a static component: " + field, () => {
      expect(run(`int = ${field}-field.`).length).to.equal(1);
      expect(run(`${field}-field = int.`).length).to.equal(1);
      expect(run(`ASSIGN ${field}-field TO <target>.`).length).to.equal(1);
    });
  }

  const notStructured = ["<simple>", "<clike>", "<csequence>", "<xsequence>", "<numeric>", "<c>", "<x>", "<int>", "<ref>",
    "<anytab>", "<index>", "psimple", "int", "str", "hex", "ints", "dref", "oref", "row-field"];
  for (const field of notStructured) {
    it("error, never structured: " + field, () => {
      expect(run(`int = ${field}-('FIELD').`).length).to.equal(1);
      expect(run(`${field}-('FIELD') = int.`).length).to.equal(1);
      expect(run(`ASSIGN ${field}-('FIELD') TO <target>.`).length).to.equal(1);
    });
  }

  const positions = [
    "int = $ + 1.",
    "$ += 1.",
    "IF $ = 1. ENDIF.",
    "IF $ IS INITIAL. ENDIF.",
    "CASE int. WHEN $. ENDCASE.",
    "str = |{ $ }|.",
    "str = $ && 'X'.",
    "int = CONV i( $ ).",
    "int = COND #( WHEN $ = 1 THEN $ ).",
    "row = VALUE #( field = $ ).",
    "row = CORRESPONDING #( $ ).",
    "MOVE-CORRESPONDING $ TO row.",
    "lcl=>read( $ ).",
    "lcl=>change( CHANGING val = $ ).",
    "PERFORM sub IN PROGRAM zfoo USING $ CHANGING $.",
    "LOOP AT $ ASSIGNING <target>. ENDLOOP.",
    "LOOP AT $ ASSIGNING FIELD-SYMBOL(<row>). ENDLOOP.",
    "LOOP AT ints INTO int WHERE table_line = $. ENDLOOP.",
    "LOOP AT ints INTO $. ENDLOOP.",
    "READ TABLE ints INDEX 1 INTO $.",
    "APPEND $ TO ints.",
    "APPEND LINES OF $ TO ints.",
    "INSERT int INTO TABLE $.",
    "SORT $ BY (name).",
    "int = lines( $ ).",
    "GET REFERENCE OF $ INTO dref.",
    "dref = REF #( $ ).",
    "dref = $.",
    "oref ?= $.",
    "ASSIGN $ TO FIELD-SYMBOL(<new>).",
    "ASSIGN $ TO <int> CASTING.",
    "ASSIGN COMPONENT 1 OF STRUCTURE $ TO <target>.",
    "WRITE $.",
    "CREATE DATA $ TYPE i.",
  ];
  for (const position of positions) {
    it("fine: " + position, () => {
      expect(run(position.split("$").join("<any>-('FIELD')"))).to.deep.equal([]);
      expect(run(position.split("$").join("pany-(name)"))).to.deep.equal([]);
    });
  }

  const names = ["'FIELD'", "`FIELD`", "name", "const", "1", "int", "row-field", "sy-index", "<any>", "<clike>", "dref->*"];
  for (const name of names) {
    it("fine, the name: " + name, () => {
      expect(run(`int = <any>-(${name}).`)).to.deep.equal([]);
      expect(run(`<any>-(${name}) = int.`)).to.deep.equal([]);
    });
  }

  it("the name is unknown, reported once", () => {
    expect(run("int = <any>-(nope).")).to.deep.equal([unknownName]);
    expect(run("<any>-(nope) = int.")).to.deep.equal([unknownName]);
    expect(run("ASSIGN <any>-(nope) TO <target>.")).to.deep.equal([unknownName]);
  });

  const behind = ["-('B')", "-(1)-(name)", "->*", "->('B')", "->('B')-('C')", "->('B')->('C')", "->*+1(2)", "->*(2)", "->('B')->*(2)"];
  for (const chain of behind) {
    it("fine behind it: " + chain, () => {
      expect(run(`hex = <any>-('A')${chain}.`)).to.deep.equal([]);
      expect(run(`<any>-('A')${chain} = hex.`)).to.deep.equal([]);
      expect(run(`ASSIGN <any>-('A')${chain} TO <target>.`)).to.deep.equal([]);
    });
  }

  const notBehind = ["-b", "->b", "+1(2)", "(2)", "[ 1 ]", "-('B')-c", "->*-b", "->*[ 1 ]", "->('B')+1(2)"];
  for (const chain of notBehind) {
    it("error, nothing static is possible behind it: " + chain, () => {
      expect(run(`hex = <any>-('A')${chain}.`).length).to.equal(1);
      expect(run(`<any>-('A')${chain} = hex.`).length).to.equal(1);
      expect(run(`ASSIGN <any>-('A')${chain} TO <target>.`).length).to.equal(1);
    });
  }

  for (const chain of ["dref->*-('A')", "<ref>->*-('A')", "<any>-('A')->*-('B')", "<any>-('A')->*->('B')"]) {
    it("a name behind a dereference is only possible in ASSIGN: " + chain, () => {
      expect(run(`ASSIGN ${chain} TO <target>.`)).to.deep.equal([]);
      expect(run(`int = ${chain}.`).length).to.equal(1);
      expect(run(`${chain} = int.`).length).to.equal(1);
      expect(run(`IF ${chain} = 1. ENDIF.`).length).to.equal(1);
      expect(run(`GET REFERENCE OF ${chain} INTO dref.`).length).to.equal(1);
    });
  }

  it("error, a name behind a static component", () => {
    expect(run("int = <any>-sub-('A').").length).to.equal(1);
    expect(run("<any>-sub-('A') = int.").length).to.equal(1);
  });

  it("error, an importing parameter is read-only", () => {
    const abap = (statement: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING val TYPE any EXPORTING res TYPE any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${statement}
  ENDMETHOD.
ENDCLASS.`;
    expect(runProgram(abap("res-('A') = val-('A').")).length).to.equal(0);
    expect(runProgram(abap("val-('A') = 1.")).map(i => i.getMessage())).to.deep.equal([`"val" cannot be modified, it is readonly`]);
  });

});
