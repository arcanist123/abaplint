import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, INSERT INTO TABLE, a substring whose length is only known at runtime", () => {
  const program = (statement: string): string => `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES ty_n4 TYPE n LENGTH 4.
TYPES ty_x2 TYPE x LENGTH 2.
TYPES ty_p5 TYPE p LENGTH 5 DECIMALS 2.
TYPES ty_ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES: BEGIN OF ty_chars,
         a TYPE ty_c2,
         b TYPE ty_c2,
       END OF ty_chars.
TYPES: BEGIN OF ty_mix,
         a TYPE ty_c2,
         b TYPE i,
       END OF ty_mix.
TYPES: BEGIN OF ty_deep,
         a TYPE string,
         b TYPE i,
       END OF ty_deep.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS two TYPE i VALUE 2.
    CONSTANTS text TYPE c LENGTH 1 VALUE 'A'.
    CONSTANTS: BEGIN OF lengths,
                 two TYPE i VALUE 2,
               END OF lengths.
    CLASS-DATA self TYPE REF TO lcl.
    DATA next TYPE REF TO lcl.
    DATA variable TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA obj TYPE REF TO lcl.
DATA strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA int8s TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA c2s TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
DATA c4s TYPE STANDARD TABLE OF ty_c4 WITH EMPTY KEY.
DATA n4s TYPE STANDARD TABLE OF ty_n4 WITH EMPTY KEY.
DATA x2s TYPE STANDARD TABLE OF ty_x2 WITH EMPTY KEY.
DATA p5s TYPE STANDARD TABLE OF ty_p5 WITH EMPTY KEY.
DATA dates TYPE STANDARD TABLE OF d WITH EMPTY KEY.
DATA stamps TYPE STANDARD TABLE OF utclong WITH EMPTY KEY.
DATA chars TYPE STANDARD TABLE OF ty_chars WITH EMPTY KEY.
DATA mixes TYPE STANDARD TABLE OF ty_mix WITH EMPTY KEY.
DATA deeps TYPE STANDARD TABLE OF ty_deep WITH EMPTY KEY.
DATA datas TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA objects TYPE STANDARD TABLE OF REF TO object WITH EMPTY KEY.
DATA tables TYPE STANDARD TABLE OF ty_ints WITH EMPTY KEY.
DATA sorted TYPE SORTED TABLE OF string WITH NON-UNIQUE KEY table_line.
DATA hashed TYPE HASHED TABLE OF i WITH UNIQUE KEY table_line.
DATA header TYPE STANDARD TABLE OF ty_c4 WITH HEADER LINE.
DATA txt TYPE ty_c4.
DATA num TYPE ty_n4.
DATA dat TYPE d.
DATA tim TYPE t.
DATA hex TYPE x LENGTH 4.
DATA pac TYPE ty_p5.
DATA str TYPE string.
DATA xstr TYPE xstring.
DATA char TYPE ty_chars.
DATA mix TYPE ty_mix.
DATA mix_ref TYPE REF TO ty_mix.
DATA txt_ref TYPE REF TO ty_c4.
DATA str_ref TYPE REF TO string.
DATA len TYPE i.
DATA off TYPE i.
CONSTANTS two TYPE i VALUE 2.
FIELD-SYMBOLS <c4> TYPE ty_c4.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <str> TYPE string.
START-OF-SELECTION.
${statement}`;

  const ok = [
    // every row type
    ...["strings", "ints", "int8s", "c2s", "c4s", "n4s", "x2s", "p5s", "dates", "stamps", "chars", "mixes", "deeps",
      "datas", "objects", "tables", "sorted", "hashed", "header"].map(t => `INSERT txt+1(len) INTO TABLE ${t}.`),
    // ways to write it
    ...["txt(len)", "txt+off(len)", "txt+off", "txt+off(*)", "txt(sy-index)", "txt+1(mix-b)", "txt(num)", "txt(pac)", "txt+sy-index",
      "txt+1(obj->variable)", "txt+1(obj->next->variable)", "txt+1(lcl=>self->variable)", "txt+obj->variable",
      "txt+obj->two(len)", "txt+1(cl_not_found=>two)", "num+1(len)", "dat+1(len)", "tim(len)", "hex(len)", "char+1(len)", "mix(len)", "mix-a(len)", "mix_ref->a(len)", "txt_ref->*(len)",
      "header(len)", "<c4>+1(len)", "<c4>+off"].map(s => `INSERT ${s} INTO TABLE strings.\nINSERT ${s} INTO TABLE mixes.`),
    // the result is a row of the table
    "INSERT txt+1(len) INTO TABLE strings ASSIGNING <str>.",
    "INSERT txt+1(len) INTO TABLE strings REFERENCE INTO str_ref.",
    "INSERT txt+1(len) INTO TABLE mixes ASSIGNING FIELD-SYMBOL(<row>).\n<row>-b = 1.",
    "INSERT txt+1(len) INTO TABLE mixes REFERENCE INTO DATA(row).\nrow->b = 1.",
    // a string has no length to compare
    "INSERT str+1(len) INTO TABLE strings.",
  ];

  const notCompatible = [
    // the length is static
    "INSERT txt+1(2) INTO TABLE strings.",
    "INSERT txt+1(2) INTO TABLE ints.",
    "INSERT txt+1(3) INTO TABLE mixes.",
    "INSERT txt+1(two) INTO TABLE strings.",
    ...["lcl=>two", "obj->two", "obj->next->two", "lcl=>self->two", "obj->lengths-two", "lcl=>text"]
      .map(length => `INSERT txt+1(${length}) INTO TABLE strings.`),
    "INSERT txt+obj->two INTO TABLE strings.",
    "INSERT txt+off(obj->two) INTO TABLE strings.",
    "INSERT txt+off(2) INTO TABLE strings.",
    "INSERT txt+off(two) INTO TABLE strings.",
    "INSERT txt+1 INTO TABLE strings.",
    "INSERT txt+1(*) INTO TABLE strings.",
    "INSERT txt(*) INTO TABLE strings.",
    "INSERT txt+1(2) INTO TABLE datas.",
    // a string, a generic type, and a component of a table expression are compared by their type
    "INSERT str+1(len) INTO TABLE ints.",
    "INSERT <c>+1(len) INTO TABLE strings.",
    "INSERT chars[ 1 ]-a(len) INTO TABLE strings.",
    // not a table
    "INSERT LINES OF txt+1(len) INTO TABLE strings.",
  ];

  for (const statement of ok) {
    it("ok, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
    });
  }

  for (const statement of notCompatible) {
    it("error, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.equal("Types not compatible");
    });
  }

  it("error, an unknown variable as the length", () => {
    const issues = runProgram(program("INSERT txt+1(foo) INTO TABLE strings."));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("foo");
  });

  it("the statements parse", () => {
    // an unknown name is only reported in a statement that parses
    for (const statement of ok.filter(s => /\b(len|off)\b/.test(s))) {
      const issues = runProgram(program(statement.replace(/\b(len|off)\b/, "unknown_name")));
      expect(issues.some(i => i.getMessage().includes("unknown_name"))).to.equal(true, statement);
    }
  });
});
