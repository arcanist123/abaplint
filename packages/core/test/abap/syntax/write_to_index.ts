import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";

const DECLARATIONS = `REPORT zfoo.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES: BEGIN OF ty_chars, a TYPE ty_c4, n TYPE n LENGTH 4, END OF ty_chars.
TYPES: BEGIN OF ty_nested, chars TYPE ty_chars, d TYPE d, END OF ty_nested.
TYPES: BEGIN OF ty_mixed, a TYPE ty_c4, i TYPE i, END OF ty_mixed.
TYPES: BEGIN OF ty_deep, a TYPE ty_c4, s TYPE string, END OF ty_deep.
TYPES ty_lines TYPE STANDARD TABLE OF ty_c4 WITH EMPTY KEY.
TYPES ty_numbers TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES ty_generic TYPE STANDARD TABLE OF ty_c4.
TYPES: BEGIN OF ty_tables, lines TYPE ty_lines, numbers TYPE ty_numbers, END OF ty_tables.
DATA lines TYPE ty_lines.
DATA line TYPE ty_chars.
DATA numtexts TYPE STANDARD TABLE OF ty_chars-n.
DATA dates TYPE STANDARD TABLE OF d.
DATA times TYPE STANDARD TABLE OF t.
DATA chars TYPE STANDARD TABLE OF ty_chars.
DATA nested TYPE STANDARD TABLE OF ty_nested.
DATA voids TYPE STANDARD TABLE OF cl_void=>ty.
DATA range TYPE RANGE OF ty_c4.
DATA numbers TYPE ty_numbers.
DATA strings TYPE STANDARD TABLE OF string.
DATA packed TYPE STANDARD TABLE OF p.
DATA hex TYPE STANDARD TABLE OF xstring.
DATA stamps TYPE STANDARD TABLE OF utclong.
DATA mixed TYPE STANDARD TABLE OF ty_mixed.
DATA deep TYPE STANDARD TABLE OF ty_deep.
DATA refs TYPE STANDARD TABLE OF REF TO ty_c4.
DATA tables TYPE STANDARD TABLE OF ty_lines WITH EMPTY KEY.
DATA head TYPE STANDARD TABLE OF ty_c4 WITH HEADER LINE.
DATA head_mixed TYPE STANDARD TABLE OF ty_mixed WITH HEADER LINE.
DATA head_sorted TYPE SORTED TABLE OF ty_c4 WITH UNIQUE KEY table_line WITH HEADER LINE.
DATA head_hashed TYPE HASHED TABLE OF ty_c4 WITH UNIQUE KEY table_line WITH HEADER LINE.
DATA head_second TYPE STANDARD TABLE OF ty_chars WITH NON-UNIQUE SORTED KEY k COMPONENTS a WITH HEADER LINE.
DATA sorted TYPE SORTED TABLE OF ty_c4 WITH NON-UNIQUE KEY table_line.
DATA hashed TYPE HASHED TABLE OF ty_c4 WITH UNIQUE KEY table_line.
DATA second TYPE STANDARD TABLE OF ty_c4 WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS table_line.
DATA struc TYPE ty_tables.
DATA strucs TYPE STANDARD TABLE OF ty_tables WITH EMPTY KEY.
DATA ref TYPE REF TO ty_lines.
DATA sref TYPE REF TO ty_tables.
DATA: name TYPE ty_c4, idx TYPE i, off TYPE i, len TYPE i, p TYPE p LENGTH 8.
CONSTANTS: const TYPE ty_lines VALUE IS INITIAL, nine TYPE i VALUE 9.
FIELD-SYMBOLS: <lines> TYPE ty_lines, <numbers> TYPE ty_numbers, <generic> TYPE ty_generic, <struc> TYPE ty_tables, <data> TYPE data.
FIELD-SYMBOLS: <standard> TYPE STANDARD TABLE, <table> TYPE TABLE, <index> TYPE INDEX TABLE, <anytab> TYPE ANY TABLE.
FIELD-SYMBOLS: <sorted> TYPE SORTED TABLE, <hashed> TYPE HASHED TABLE.
FORM valid TABLES p1 p2 STRUCTURE line USING p3 TYPE STANDARD TABLE p4 TYPE ty_lines CHANGING p5 TYPE ty_generic.
  WRITE 'A' TO p1 INDEX 1.
  WRITE 'A' TO p2 INDEX 1.
  WRITE 'A' TO p3 INDEX 1.
  WRITE 'A' TO p4+1(1) INDEX 1.
  WRITE 'A' TO p5 INDEX 1.
ENDFORM.
START-OF-SELECTION.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

/** the messages of each statement, all of them are in one program, the declarations must not have any */
function run(statements: readonly string[]): string[][] {
  const ret: string[][] = statements.map(() => []);
  const file = new MemoryFile("zfoo.prog.abap", DECLARATIONS + statements.join("\n"));
  for (const issue of new Registry().addFile(file).parse().findIssues()) {
    if (["parser_error", "check_syntax", "unknown_types"].includes(issue.getKey())) {
      const index = issue.getStart().getRow() - FIRST_ROW;
      expect(index, issue.getMessage()).to.be.at.least(0);
      ret[index].push(issue.getMessage());
    }
  }
  return ret;
}

function check(title: string, statements: readonly string[], expected?: RegExp) {
  it(title, () => {
    const wrong = run(statements)
      .map((messages, index) => ({statement: statements[index], messages}))
      .filter(({messages}) => expected === undefined ? messages.length > 0
        : messages.length !== 1 || !expected.test(messages[0]));
    expect(wrong).to.deep.equal([]);
  });
}

const WRONG_TABLE = /must be a standard table without secondary keys and with a character-like row type$/;
const NOT_CHARACTER_LIKE = /must be a character-like field/;

describe("check_syntax, WRITE TO itab INDEX, a row of an internal table", () => {

  const valid = ["lines", "numtexts", "dates", "times", "chars", "nested", "voids", "range", "head", "struc-lines",
    "ref->*", "sref->lines", "<lines>", "<generic>", "<struc>-lines", "<standard>", "<table>"];
  for (const suffix of ["", "+1(1)", "(1)", "+1", "+off(len)", "+9(1)", "(9)", "+nine(1)", "+-1(1)"]) {
    check(`a standard table with character-like rows, "${suffix}"`, valid.map(target => `WRITE 'A' TO ${target}${suffix} INDEX 1.`));
  }

  check("the table body", ["lines[]", "head[]", "struc-lines[]", "<lines>[]", "<standard>[]", "lines[]+1(1)", "lines[](1)", "lines[]+1",
    "head[]+1(1)", "struc-lines[]+1(1)", "<lines>[]+off(len)"].map(target => `WRITE 'A' TO ${target} INDEX 1.`));

  const wrong = ["numbers", "strings", "packed", "hex", "stamps", "mixed", "deep", "refs", "tables", "head_mixed", "sorted", "hashed",
    "second", "head_sorted", "head_hashed", "head_second", "struc-numbers", "sref->numbers", "<numbers>", "<struc>-numbers",
    "<index>", "<anytab>", "<sorted>", "<hashed>"];
  for (const suffix of ["", "+1(1)", "+-1(1)"]) {
    check(`error, another table or row type, "${suffix}"`, wrong.map(target => `WRITE 'A' TO ${target}${suffix} INDEX 1.`), WRONG_TABLE);
  }

  check("error, the body of another table",
        ["numbers[]", "head_mixed[]", "head_sorted[]", "numbers[]+1(1)", "head_mixed[]+1(1)"]
          .map(target => `WRITE 'A' TO ${target} INDEX 1.`), WRONG_TABLE);

  check("the index and other additions", [
    "WRITE 'A' TO lines INDEX idx.",
    "WRITE 'A' TO lines INDEX sy-tabix.",
    "WRITE 'A' INDEX 1 TO lines.",
    "WRITE 'A' TO lines LEFT-JUSTIFIED INDEX 1.",
    "WRITE sy-datum TO lines INDEX 1 DD/MM/YYYY.",
    "WRITE p TO lines+1(2) INDEX idx CURRENCY 'EUR' NO-SIGN.",
    "WRITE 'A' TO lines INDEX 1 USING EDIT MASK '_'.",
    "WRITE (name) TO lines INDEX 1.",
    "WRITE: 'A' TO lines INDEX 1, 'B' TO name, 'C' TO lines INDEX 2.",
    "DATA(inline) = lines. WRITE 'A' TO inline INDEX 1.",
    "ASSIGN lines TO FIELD-SYMBOL(<inline>). WRITE 'A' TO <inline> INDEX 1.",
    "RANGES ranges FOR name. WRITE 'A' TO ranges INDEX 1.",
  ]);

  it("error, an offset behind the table body in other statements", () => {
    const wrong = run(["CLEAR lines[]+1(1).", "lines[]+1(1) = 'A'.", "WRITE lines[]+1(1) TO name."]);
    expect(wrong.filter(messages => messages.length === 0)).to.deep.equal([]);
  });

  check("error, unknown names", [
    "WRITE 'A' TO lines INDEX nope.",
    "WRITE 'A' TO lines+nope(1) INDEX 1.",
    "WRITE 'A' TO nope INDEX 1.",
  ], /"nope" not found/);

  check("error, a constant", ["WRITE 'A' TO const INDEX 1."], /cannot be modified/);

  check("error, an internal table without INDEX", [
    "lines", "lines+1(1)", "lines[]", "lines[]+1(1)", "head[]", "head[]+1(1)", "chars",
    "<lines>", "<standard>", "struc-lines", "ref->*", "numbers", "head_mixed",
  ].map(target => `WRITE 'A' TO ${target}.`), NOT_CHARACTER_LIKE);

  check("the header line without INDEX", ["head", "head+1(1)", "head_sorted", "head_hashed", "head_second"]
    .map(target => `WRITE 'A' TO ${target}.`));

  check("error, INDEX with the length *, a table expression, or something that is no table", [
    "WRITE 'A' TO lines(*) INDEX 1.",
    "WRITE 'A' TO strucs[ 1 ]-lines INDEX 1.",
    "WRITE 'A' TO tables[ 1 ] INDEX 1.",
    "WRITE 'A' TO idx INDEX 1.",
    "WRITE 'A' TO <data> INDEX 1.",
  ], NOT_CHARACTER_LIKE);

  check("error, in a class", ["lines", "lines+1(1)", "<standard>", "struc-lines", "numbers"].map((target, index) =>
    `CLASS lcl${index} DEFINITION. PUBLIC SECTION. METHODS m. ENDCLASS. CLASS lcl${index} IMPLEMENTATION. METHOD m. `
    + `WRITE 'A' TO ${target} INDEX 1. ENDMETHOD. ENDCLASS.`), NOT_CHARACTER_LIKE);

});
