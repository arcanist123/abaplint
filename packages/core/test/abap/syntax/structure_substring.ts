import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, a structure and a substring whose length is only known at runtime", () => {
  const program = (statement: string): string => `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES: BEGIN OF ty_chars,
         a TYPE ty_c4,
         b TYPE ty_c4,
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
         s TYPE string,
       END OF ty_deep.
TYPES: BEGIN OF ty_nest,
         s TYPE ty_mix,
         z TYPE i,
       END OF ty_nest.
TYPES: BEGIN OF ty_one,
         a TYPE c LENGTH 1,
         b TYPE i,
       END OF ty_one.
TYPES: BEGIN OF ty_num,
         n TYPE n LENGTH 3,
         b TYPE i,
       END OF ty_num.
TYPES BEGIN OF ty_inc.
INCLUDE TYPE ty_mix.
TYPES z TYPE i.
TYPES END OF ty_inc.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS two TYPE i VALUE 2.
    DATA variable TYPE i.
    CLASS-METHODS get_int RETURNING VALUE(val) TYPE ty_int.
    CLASS-METHODS get_mix RETURNING VALUE(val) TYPE ty_mix.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get_int.
  ENDMETHOD.
  METHOD get_mix.
  ENDMETHOD.
ENDCLASS.
DATA obj TYPE REF TO lcl.
DATA mix TYPE ty_mix.
DATA int TYPE ty_int.
DATA deep TYPE ty_deep.
DATA nest TYPE ty_nest.
DATA one TYPE ty_one.
DATA: BEGIN OF outer,
        m TYPE ty_mix,
        i TYPE ty_int,
      END OF outer.
DATA num_start TYPE ty_num.
DATA inc TYPE ty_inc.
DATA char TYPE ty_chars.
DATA int_ref TYPE REF TO ty_int.
DATA char_ref TYPE REF TO ty_chars.
DATA data_ref TYPE REF TO data.
DATA obj_ref TYPE REF TO object.
DATA stamp TYPE utclong.
DATA mixes TYPE STANDARD TABLE OF ty_mix WITH EMPTY KEY.
DATA int_rows TYPE STANDARD TABLE OF ty_int WITH EMPTY KEY.
DATA deeps TYPE STANDARD TABLE OF ty_deep WITH EMPTY KEY.
DATA nests TYPE STANDARD TABLE OF ty_nest WITH EMPTY KEY.
DATA ones TYPE STANDARD TABLE OF ty_one WITH EMPTY KEY.
DATA nums TYPE STANDARD TABLE OF ty_num WITH EMPTY KEY.
DATA incs TYPE STANDARD TABLE OF ty_inc WITH EMPTY KEY.
DATA chars TYPE STANDARD TABLE OF ty_chars WITH EMPTY KEY.
DATA datas TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA header TYPE STANDARD TABLE OF ty_chars WITH HEADER LINE.
DATA txt TYPE ty_c4.
DATA data TYPE ty_c4.
DATA num TYPE n LENGTH 4.
DATA dat TYPE d.
DATA tim TYPE t.
DATA hex TYPE x LENGTH 4.
DATA str TYPE string.
DATA len TYPE i.
DATA off TYPE i.
CONSTANTS three TYPE i VALUE 3.
FIELD-SYMBOLS <mix> TYPE ty_mix.
FIELD-SYMBOLS <c2> TYPE ty_c2.
FIELD-SYMBOLS <c> TYPE c.
START-OF-SELECTION.
${statement}`;

  const substrings = ["txt+1(len)", "txt(len)", "txt+off", "txt+off(*)", "txt+1(obj->variable)", "txt+1(sy-index)", "num+1(len)",
    "dat+1(len)", "tim+off", "hex+1(len)", "char+1(len)", "char-a(len)", "mix(len)", "header+1(len)", "header-a(len)", "char_ref->a(len)",
    "char_ref->*+1(len)", "<c2>+1(len)", "data(len)"];

  const ok = [
    // an assignment between data objects, in both directions
    ...["mix", "int", "deep", "nest", "one", "inc", "num_start", "char", "<mix>", "int_rows", "data_ref", "obj_ref", "stamp"]
      .flatMap(s => [`${s} = txt+1(len).`, `txt+1(len) = ${s}.`]),
    ...substrings.flatMap(s => [`mix = ${s}.\nint = ${s}.`, `${s} = mix.\n${s} = int.`]),
    "MOVE txt+1(len) TO mix.",
    "MOVE mix TO txt+1(len).",
    "MOVE int TO txt+off.",
    "MOVE EXACT txt+1(len) TO mix.",
    "MOVE EXACT mix TO txt+1(len).",
    "mix = ( txt+1(len) ).",
    "txt+1(len) = ( int ).",
    "txt+1(len) = int_ref->*.",
    "txt+1(len) = int = int.",
    "int = txt+1(len) = int.",
    "deep = txt(len) = int.",
    // both sides are substrings
    "txt(len) = str(len).",
    "mix(len) = txt+1(len).",
    "txt+1(3) = mix(len).",
    // behind a table expression
    "int = chars[ 1 ]-a(len).",
    "deep = chars[ 1 ]-a+off.",
    "chars[ 1 ]-a(len) = mix.",
    // the result of an expression or a method, a structure that starts with a character-like component
    "txt+1(len) = lcl=>get_mix( ).",
    "txt+1(len) = VALUE ty_mix( ).",
    "txt+1(len) = COND ty_mix( WHEN len = 1 THEN mix ).",
    "txt+1(len) = mixes[ 1 ].",
    "chars[ 1 ]-a(len) = VALUE ty_mix( ).",
    "READ TABLE mixes INTO txt+1(len) INDEX 1.",
    // rows
    ...["mixes", "nests", "ones", "incs", "nums", "chars"].flatMap(t =>
      ["txt+1(len)", "txt+off", "char+1(len)", "char-a+off(*)", "mix(len)", "chars[ 1 ]-a(len)", "header-a(len)"].map(s =>
        `APPEND ${s} TO ${t}.\nINSERT ${s} INTO ${t} INDEX 1.`)),
    "LOOP AT mixes INTO mix.\n  INSERT txt+1(len) INTO mixes.\nENDLOOP.",
    "int = COND #( WHEN len = 1 THEN txt+1(len) ).",
    "mixes = VALUE #( ( txt+1(len) ) ).",
    "outer = VALUE #( m = txt+1(len) i = txt+1(len) ).",
    "outer-m = txt+1(len).",
    // a static length that fits
    "mix = txt+1(2).",
    "txt+off(2) = mix(2).",
    // the length of a generic field is not known
    "mix = <c>+1(len).",
  ];

  const errors: {[message: string]: string[]} = {
    "Incompatible types": [
      // the length is static
      "mix = txt+1(3).",
      "mix = txt+off(3).",
      "mix = txt+1(three).",
      "int = txt+1(obj->two).",
      "txt+1(3) = mix.",
      "txt+off(3) = mix.",
      "txt+1(obj->two) = int.",
      "MOVE txt+1(3) TO mix.",
      "int = txt(3) = txt(len).",
      // a string and a generic type
      "mix = str+1(len).",
      "int = <c>+1(len).",
      "<c>+1(len) = int.",
      // the result of an expression or a method, or a table expression
      "txt+1(len) = VALUE ty_int( ).",
      "txt+1(len) = COND ty_int( WHEN len = 1 THEN int ).",
      "txt+1(len) = lcl=>get_int( ).",
      "txt+1(len) = NEW lcl( ).",
      "txt+1(len) = int_rows[ 1 ].",
      "txt+1(len) = CAST ty_int( data_ref )->*.",
      "num+1(len) = VALUE ty_mix( ).",
      "num+1(len) = lcl=>get_mix( ).",
      "chars[ 1 ]-a(len) = int.",
      "READ TABLE int_rows INTO txt+1(len) INDEX 1.",
      "READ TABLE mixes INTO num+1(len) INDEX 1.",
      "READ TABLE mixes INTO txt+1(3) INDEX 1.",
      // rows
      ...["int_rows", "deeps", "datas"].map(t => `APPEND txt+1(len) TO ${t}.`),
      "APPEND chars[ 1 ]-a(len) TO int_rows.",
      "APPEND txt+1(3) TO mixes.",
      "APPEND txt+off(3) TO mixes.",
      ...["num+1(len)", "dat+1(len)", "hex+1(len)", "str+1(len)"].map(s => `APPEND ${s} TO mixes.`),
      "APPEND num+1(len) TO nums.",
    ],
    "Types not compatible": [
      ...["int_rows", "deeps", "datas"].map(t => `INSERT txt+1(len) INTO ${t} INDEX 1.`),
      "INSERT num+1(len) INTO mixes INDEX 1.",
      "INSERT txt+1(3) INTO mixes INDEX 1.",
    ],
  };

  for (const statement of ok) {
    it("ok, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
      // an unknown name is only reported in a statement that parses, "data(unknown_name)" is a declaration
      if (/\b(len|off)\b/.test(statement) && statement.startsWith("data(") === false) {
        const unknown = runProgram(program(statement.replace(/\b(len|off)\b/, "unknown_name")));
        expect(unknown.some(i => i.getMessage().includes("unknown_name"))).to.equal(true, "does not parse");
      }
    });
  }

  for (const message of Object.keys(errors)) {
    for (const statement of errors[message]) {
      it("error, " + statement, () => {
        const issues = runProgram(program(statement));
        expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
        expect(issues[0].getMessage()).to.equal(message);
      });
    }
  }

  it("error, calculations with the structure", () => {
    for (const statement of ["txt+1(len) += mix.", "txt+1(len) &&= mix.", "mix &&= txt+1(len)."]) {
      expect(runProgram(program(statement)).length).to.equal(1, statement);
    }
  });

  it("an inline declaration keeps its type", () => {
    const issues = runProgram(program("DATA(copy) = txt+1(3).\nmix = copy."));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Incompatible types");
  });
});
