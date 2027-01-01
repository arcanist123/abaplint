import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, a structure compared with a substring whose length is only known at runtime", () => {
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
TYPES: BEGIN OF ty_num,
         n TYPE n LENGTH 3,
         b TYPE i,
       END OF ty_num.
TYPES: BEGIN OF ty_hex,
         x TYPE x LENGTH 2,
         a TYPE ty_c2,
       END OF ty_hex.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS three TYPE i VALUE 3.
    DATA variable TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA mixes TYPE STANDARD TABLE OF ty_mix WITH DEFAULT KEY.
DATA chars TYPE STANDARD TABLE OF ty_chars WITH DEFAULT KEY.
DATA mix_header TYPE STANDARD TABLE OF ty_mix WITH HEADER LINE.
DATA nest TYPE ty_nest.
DATA digits TYPE ty_num.
DATA hex_start TYPE ty_hex.
DATA txt_ref TYPE REF TO ty_c4.
DATA txt TYPE ty_c4.
DATA num TYPE n LENGTH 4.
DATA dat TYPE d.
DATA hex TYPE x LENGTH 2.
DATA str TYPE string.
DATA xstr TYPE xstring.
DATA char TYPE ty_chars.
DATA mix TYPE ty_mix.
DATA int TYPE ty_int.
DATA deep TYPE ty_deep.
DATA mix_ref TYPE REF TO ty_mix.
DATA header TYPE STANDARD TABLE OF ty_c4 WITH HEADER LINE.
DATA obj TYPE REF TO lcl.
DATA len TYPE i.
DATA off TYPE i.
CONSTANTS three TYPE i VALUE 3.
FIELD-SYMBOLS <c4> TYPE ty_c4.
FIELD-SYMBOLS <mix> TYPE ty_mix.
START-OF-SELECTION.
${statement}`;

  const compare = (condition: string) => `IF ${condition}.\nENDIF.`;

  const ok = [
    // ways to write the substring, on both sides
    ...["txt+1(len)", "txt(len)", "txt+off", "txt+off(*)", "txt(sy-index)", "txt+1(obj->variable)", "char+1(len)", "mix-a(len)",
      "mix_ref->a(len)", "txt_ref->*(len)", "header(len)", "<c4>+1(len)", "chars[ 1 ]-a(len)", "( txt+1(len) )"]
      .flatMap(s => [compare(`mix = ${s}`), compare(`${s} = mix`)]),
    // the structures
    ...["nest", "digits", "char", "<mix>", "mix_ref->*", "mix_header", "mixes[ 1 ]", "( mix )"].map(s => compare(`${s} = txt+off`)),
    // the operators
    ...["<>", "<", ">", "<=", ">=", "EQ", "NE", "LT", "GT", "LE", "GE"].map(o => compare(`mix ${o} txt+1(len)`)),
    compare("mix BETWEEN txt+1(len) AND txt+off"),
    compare("NOT mix = txt+1(len) AND len = 1"),
    // the places
    "IF len = 1.\nELSEIF mix = txt+1(len).\nENDIF.",
    "WHILE mix = txt+1(len).\nENDWHILE.",
    "CHECK mix = txt+1(len).",
    "ASSERT mix = txt+1(len).",
    "CASE mix.\n  WHEN txt+1(len).\nENDCASE.",
    "DATA(res) = COND i( WHEN mix = txt+1(len) THEN 1 ).",
    "DATA(res) = xsdbool( mix = txt+1(len) ).",
    // a static length that fits
    compare("mix = txt+1(2)"),
  ];
  for (const statement of ok) {
    it(statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  const wrong = [
    // a static length
    ...["txt+1(3)", "txt+off(3)", "txt(three)", "txt+1(obj->three)", "txt"].flatMap(s => [`mix = ${s}`, `${s} = mix`]),
    // a structure that starts with something else, or a deep one
    ...["int", "deep", "hex_start"].flatMap(s => [`${s} = txt+1(len)`, `txt+off <> ${s}`, `${s} = ( txt+1(len) )`]),
    // a part of a string, or of a field of another type
    ...["str+1(len)", "xstr(len)", "num+1(len)", "num+off", "dat(len)", "hex(len)"].flatMap(s => [`mix = ${s}`, `${s} = mix`]),
    // expressions
    "mix = txt+1(len) && txt",
    "mix = CONV ty_c4( txt+1(len) )",
  ];
  for (const condition of wrong) {
    it("error: " + condition, () => {
      const issues = runProgram(program(compare(condition)));
      expect(issues.map(i => i.getMessage())).to.deep.equal(["Incompatible types for comparison"]);
    });
  }
});
