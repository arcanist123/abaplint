import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, READ TABLE WITH KEY, a substring whose length is only known at runtime", () => {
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
TYPES: BEGIN OF ty_row,
         mix TYPE ty_mix,
         int TYPE ty_int,
         deep TYPE ty_deep,
         ref TYPE REF TO data,
         obj TYPE REF TO object,
         str TYPE string,
         num TYPE i,
         stamp TYPE utclong,
       END OF ty_row.
TYPES: BEGIN OF ty_keys,
         mix TYPE ty_mix,
         int TYPE ty_int,
       END OF ty_keys.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS three TYPE i VALUE 3.
    DATA variable TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY by_mix COMPONENTS mix int.
DATA hashed TYPE HASHED TABLE OF ty_keys WITH UNIQUE KEY mix int.
DATA mixes TYPE STANDARD TABLE OF ty_mix WITH DEFAULT KEY.
DATA ints TYPE STANDARD TABLE OF ty_int WITH DEFAULT KEY.
DATA refs TYPE STANDARD TABLE OF REF TO data WITH DEFAULT KEY.
DATA strings TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA sorted TYPE SORTED TABLE OF ty_mix WITH NON-UNIQUE KEY table_line.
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
START-OF-SELECTION.
${statement}`;

  const read = (key: string, table = "rows") => `READ TABLE ${table} WITH ${key} TRANSPORTING NO FIELDS.`;

  const ok = [
    // the types of the components and rows
    ...["mix", "int", "deep", "ref", "obj", "str", "num", "stamp"].map(c => read(`KEY ${c} = txt+1(len)`)),
    ...["mixes", "ints", "refs", "strings", "sorted"].map(t => read("KEY table_line = txt+1(len)", t)),
    // ways to write the substring
    ...["txt(len)", "txt+off", "txt+off(*)", "txt+1(obj->variable)", "num+1(len)", "num+off", "dat(len)", "hex(len)", "char+1(len)",
      "mix(len)", "mix-a(len)", "mix_ref->a(len)", "header(len)", "<c4>+1(len)"].flatMap(s => [
      read(`KEY mix = ${s}`), read(`KEY int = ${s}`), read(`KEY table_line = ${s}`, "refs")]),
    // additions
    read("TABLE KEY table_line = txt+1(len)", "sorted"),
    read("TABLE KEY mix = txt+1(len) int = txt+off", "hashed"),
    read("TABLE KEY by_mix COMPONENTS mix = txt+1(len) int = txt+off"),
    read("KEY by_mix COMPONENTS mix = mix int = txt+1(len)"),
    "READ TABLE rows WITH KEY num = 1 int = txt+1(len) BINARY SEARCH TRANSPORTING NO FIELDS.",
    "READ TABLE mixes WITH KEY table_line = txt+1(len) INTO DATA(row).\nrow-b = 1.",
    "READ TABLE ints WITH KEY table_line = txt+1(len) ASSIGNING FIELD-SYMBOL(<row>).\n<row>-b = 1.",
    // table expressions
    "DATA(row) = rows[ int = txt+1(len) ].",
    "DATA(row) = mixes[ table_line = txt+1(len) ].",
    "IF line_exists( rows[ KEY by_mix mix = mix int = txt+1(len) ] ).\nENDIF.",
    "DATA(index) = line_index( rows[ ref = txt+1(len) ] ).",
    // a static length that fits
    read("KEY mix = txt+1(2)"),
  ];
  for (const statement of ok) {
    it(statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  const wrong = [
    // a static length
    ...["txt+1(3)", "txt+off(3)", "txt(three)", "txt+1(obj->three)", "txt"].flatMap(s => [
      read(`KEY mix = ${s}`), read(`KEY int = ${s}`), read(`KEY table_line = ${s}`, "refs")]),
    // a part of a string
    ...["str+1(len)", "xstr(len)"].flatMap(s => [read(`KEY mix = ${s}`), read(`KEY ref = ${s}`)]),
    // expressions
    ...["( txt+1(len) )", "txt+1(len) && txt", "CONV ty_c4( txt+1(len) )"].flatMap(s => [
      read(`KEY mix = ${s}`), read(`KEY int = ${s}`)]),
    read("TABLE KEY table_line = txt+1(3)", "sorted"),
  ];
  for (const statement of wrong) {
    it("error: " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.map(i => i.getMessage())).to.deep.equal(["ComponentCompareSimple, incompatible types"]);
    });
  }

  it("error: an unknown variable as the length", () => {
    const issues = runProgram(program(read("KEY mix = txt+1(nope)")));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("nope");
  });
});
