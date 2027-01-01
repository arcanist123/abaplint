import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, READ TABLE FROM, a substring whose length is only known at runtime", () => {
  const program = (statement: string, method = ""): string => `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES ty_ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES: BEGIN OF ty_chars,
         a TYPE ty_c2,
         b TYPE ty_c2,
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
         b TYPE string,
       END OF ty_deep.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS three TYPE i VALUE 3.
    DATA variable TYPE i.
    CLASS-METHODS run IMPORTING param TYPE ty_c4 any_rows TYPE ANY TABLE.
ENDCLASS.
DATA obj TYPE REF TO lcl.
DATA strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA c2s TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
DATA dates TYPE STANDARD TABLE OF d WITH EMPTY KEY.
DATA chars TYPE STANDARD TABLE OF ty_chars WITH EMPTY KEY.
DATA mixes TYPE STANDARD TABLE OF ty_mix WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY by_b COMPONENTS b.
DATA int_rows TYPE STANDARD TABLE OF ty_int WITH EMPTY KEY.
DATA deeps TYPE STANDARD TABLE OF ty_deep WITH EMPTY KEY.
DATA datas TYPE STANDARD TABLE OF REF TO data WITH DEFAULT KEY.
DATA objects TYPE STANDARD TABLE OF REF TO object WITH DEFAULT KEY.
DATA tables TYPE STANDARD TABLE OF ty_ints WITH EMPTY KEY.
DATA sorted TYPE SORTED TABLE OF ty_mix WITH NON-UNIQUE KEY a.
DATA hashed TYPE HASHED TABLE OF ty_mix WITH UNIQUE KEY a.
DATA header TYPE STANDARD TABLE OF ty_c4 WITH HEADER LINE.
DATA mix_header TYPE STANDARD TABLE OF ty_mix WITH HEADER LINE.
DATA txt TYPE ty_c4.
DATA num TYPE n LENGTH 4.
DATA dat TYPE d.
DATA hex TYPE x LENGTH 2.
DATA str TYPE string.
DATA xstr TYPE xstring.
DATA char TYPE ty_chars.
DATA mix TYPE ty_mix.
DATA mix_ref TYPE REF TO ty_mix.
DATA txt_ref TYPE REF TO ty_c4.
DATA len TYPE i.
DATA off TYPE i.
CONSTANTS three TYPE i VALUE 3.
FIELD-SYMBOLS <c4> TYPE ty_c4.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <mix> TYPE ty_mix.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${method}
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
${statement}`;

  const read = (table: string, source: string) => `READ TABLE ${table} FROM ${source} TRANSPORTING NO FIELDS.`;

  const ok = [
    // every row type
    ...["strings", "ints", "c2s", "dates", "chars", "mixes", "int_rows", "deeps", "datas", "objects", "tables",
      "sorted", "hashed", "header", "mix_header"].map(t => read(t, "txt+1(len)")),
    // ways to write it
    ...["txt(len)", "txt+off", "txt+off(*)", "txt+off(len)", "txt(sy-index)", "txt+1(obj->variable)", "num+1(len)", "dat+1(len)",
      "hex(len)", "char+1(len)", "mix(len)", "mix-a(len)", "mix_ref->a(len)", "txt_ref->*(len)", "header(len)", "<c4>(len)"]
      .flatMap(s => [read("mixes", s), read("datas", s)]),
    // additions
    "READ TABLE mixes FROM txt+1(len) INTO mix.",
    "READ TABLE mixes FROM txt+1(len) INTO DATA(row).\nrow-b = 1.",
    "READ TABLE mixes FROM txt+1(len) INTO txt+1(len).",
    "READ TABLE mixes FROM txt+1(len) INTO mix TRANSPORTING a.",
    "READ TABLE mixes FROM txt+1(len) ASSIGNING <mix>.",
    "READ TABLE mixes FROM txt+1(len) ASSIGNING FIELD-SYMBOL(<row>).\n<row>-b = 1.",
    "READ TABLE mixes FROM txt+1(len) REFERENCE INTO mix_ref.",
    "READ TABLE mixes FROM txt+1(len) REFERENCE INTO DATA(ref).\nref->b = 1.",
    "READ TABLE mixes FROM txt+1(len) USING KEY by_b TRANSPORTING NO FIELDS.",
    "READ TABLE mix_header FROM txt+1(len).",
  ];

  const notCompatible = [
    // the length is static
    read("mixes", "txt"),
    ...["txt+1(3)", "txt+1", "txt+1(*)", "txt+off(3)", "txt+1(three)", "txt+1(obj->three)"]
      .flatMap(s => [read("mixes", s), read("datas", s)]),
    read("int_rows", "txt+1(2)"),
    "READ TABLE mixes FROM txt+1(3) USING KEY by_b TRANSPORTING NO FIELDS.",
    "READ TABLE mix_header FROM txt+1(3).",
    // a string, a generic type, a table expression and an expression are compared by their type
    read("mixes", "str+1(len)"),
    read("mixes", "xstr(len)"),
    read("datas", "str+1(len)"),
    read("datas", "<c>+1(len)"),
    read("datas", "chars[ 1 ]-a(len)"),
    read("mixes", "( txt+1(len) )"),
    read("mixes", "txt+1(len) && txt"),
  ];

  for (const statement of ok) {
    it("ok, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
      // an unknown name is only reported in a statement that parses
      if (/\b(len|off)\b/.test(statement)) {
        const unknown = runProgram(program(statement.replace(/\b(len|off)\b/, "unknown_name")));
        expect(unknown.length).to.equal(1);
        expect(unknown[0].getMessage()).to.include("unknown_name");
      }
    });
  }

  for (const statement of notCompatible) {
    it("error, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.equal("READ TABLE, FROM must be compatible");
    });
  }

  it("parameters of a method, as the field and as the table", () => {
    for (const statement of [read("mixes", "param+1(len)"), read("any_rows", "txt+1(len)")]) {
      const issues = runProgram(program("", statement));
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
    }
    const issues = runProgram(program("", read("mixes", "param+1(3)")));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("READ TABLE, FROM must be compatible");
  });

  it("error, the target of INTO is still compared", () => {
    const issues = runProgram(program("READ TABLE mixes FROM txt+1(len) INTO str."));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Incompatible types");
  });
});
