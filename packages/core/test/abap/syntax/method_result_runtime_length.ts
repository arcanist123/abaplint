import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, a substring of a method result whose length is only known at runtime is assigned", () => {
  const program = (statement: string): string => `
TYPES ty_c2 TYPE c LENGTH 2.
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
TYPES ty_ref TYPE REF TO ty_mix.
TYPES: BEGIN OF ENUM ty_enum,
         one,
         two,
       END OF ENUM ty_enum.
TYPES: BEGIN OF ty_all,
         txt TYPE c LENGTH 4,
         num TYPE n LENGTH 4,
         dat TYPE d,
         tim TYPE t,
         hex TYPE x LENGTH 2,
         str TYPE string,
         xstr TYPE xstring,
         count TYPE i,
         mix TYPE ty_mix,
         ref TYPE ty_ref,
       END OF ty_all.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS three TYPE i VALUE 3.
    DATA variable TYPE i.
    DATA txt TYPE c LENGTH 4.
    DATA str TYPE string.
    DATA mix TYPE ty_mix.
    CLASS-METHODS get IMPORTING val TYPE i OPTIONAL RETURNING VALUE(result) TYPE ty_all.
    CLASS-METHODS get_ref RETURNING VALUE(result) TYPE ty_ref.
    METHODS inst RETURNING VALUE(result) TYPE ty_all.
    METHODS self RETURNING VALUE(result) TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD get_ref.
  ENDMETHOD.
  METHOD inst.
  ENDMETHOD.
  METHOD self.
  ENDMETHOD.
ENDCLASS.
DATA obj TYPE REF TO lcl.
DATA mix TYPE ty_mix.
DATA int TYPE ty_int.
DATA deep TYPE ty_deep.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA rows TYPE STANDARD TABLE OF ty_int WITH EMPTY KEY.
DATA int_ref TYPE REF TO ty_int.
DATA data_ref TYPE REF TO data.
DATA obj_ref TYPE REF TO object.
DATA stamp TYPE utclong.
DATA enum TYPE ty_enum.
DATA str TYPE string.
DATA xstr TYPE xstring.
DATA txt TYPE c LENGTH 4.
DATA: BEGIN OF outer,
        int TYPE ty_int,
      END OF outer.
DATA len TYPE i.
DATA off TYPE i.
CONSTANTS three TYPE i VALUE 3.
FIELD-SYMBOLS <int> TYPE ty_int.
START-OF-SELECTION.
${statement}`;

  const ok = [
    // whatever the target is
    ...["mix", "int", "deep", "ints", "rows", "int_ref", "data_ref", "obj_ref", "stamp", "enum", "str", "xstr", "len", "<int>",
      "int_ref->*", "rows[ 1 ]", "outer-int", "txt+1(len)"]
      .flatMap(t => [`${t} = lcl=>get( )-txt(len).`, ...t === "rows[ 1 ]" ? [] : [`MOVE lcl=>get( )-txt+1(len) TO ${t}.`]]),
    // whatever the substring is
    ...["get( )-txt+off", "get( )-txt+off(*)", "get( )-txt+off(len)", "get( )-txt+1(obj->variable)", "get( )-txt(sy-index)",
      "get( )-num(len)", "get( )-dat(len)", "get( )-tim+off", "get( )-hex(len)", "get( )-mix(len)", "get( )-mix-a(len)",
      "get( )-ref->a(len)", "get( 1 )-txt(len)", "get( val = len )-txt(len)", "get_ref( )->a(len)"]
      .map(s => `int = lcl=>${s}.`),
    "int = obj->inst( )-txt(len).",
    "int = obj->self( )->inst( )-txt(len).",
    "int = obj->self( )->txt(len).",
    "int = obj->self( )->txt+off.",
    "int = obj->self( )->mix-a(len).",
    "int = ( lcl=>get( )-txt(len) ).",
    "int = ( ( lcl=>get( )-txt(len) ) ).",
    "int = int = lcl=>get( )-txt(len).",
    "txt+1(len) = int = lcl=>get( )-txt(len).",
    "MOVE lcl=>get( )-txt(len) ?TO int.",
  ];

  const errors = [
    // a static length
    "int = lcl=>get( )-txt.",
    "int = lcl=>get( )-txt+1(1).",
    "int = lcl=>get( )-txt+1.",
    "mix = lcl=>get( )-txt(3).",
    "mix = lcl=>get( )-txt+off(3).",
    "mix = lcl=>get( )-txt(three).",
    "mix = lcl=>get( )-txt(lcl=>three).",
    "mix = lcl=>get( )-txt(obj->three).",
    "int = obj->self( )->mix-a.",
    // a part of a string, a number
    "mix = lcl=>get( )-str(len).",
    "int = lcl=>get( )-str+off.",
    "int = lcl=>get( )-xstr(len).",
    "int = obj->self( )->str(len).",
    "int = lcl=>get( )-count(len).",
    // NEW and CAST
    "int = NEW lcl( )->inst( )-txt(len).",
    "int = NEW lcl( )->self( )->txt(len).",
    "int = NEW lcl( )->txt(len).",
    "int = CAST ty_mix( data_ref )->a(len).",
    "int = CAST lcl( obj_ref )->inst( )-txt(len).",
    // an expression
    "int = lcl=>get( )-txt(len) && txt.",
    "int = lcl=>get( )-txt(len) + 1.",
    "int += lcl=>get( )-txt(len).",
    "int &&= lcl=>get( )-txt(len).",
    // other assignments
    "int ?= lcl=>get( )-txt(len).",
    "MOVE EXACT lcl=>get( )-txt(len) TO int.",
    "MOVE ( lcl=>get( )-txt(len) ) TO int.",
    "MOVE lcl=>get( )-txt(len) TO rows[ 1 ].",
    // the second assignment of a chain
    "int = mix = lcl=>get( )-txt(len).",
    "int = str = lcl=>get( )-txt(len).",
  ];

  for (const statement of ok) {
    it("ok, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
      // an unknown method is only reported in a statement that parses
      const unknown = runProgram(program(statement.replace(/(lcl=>|obj->)(get|get_ref|inst|self)\(/, "$1unknown_name(")));
      expect(unknown.length).to.equal(1, "does not parse");
    });
  }

  for (const statement of errors) {
    it("error, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.match(/^Incompatible types|cannot be converted|not numeric|does not permit|MOVE EXACT/i);
    });
  }

  it("the static type still decides in other positions", () => {
    for (const statement of [
      "int = CONV ty_int( lcl=>get( )-txt(len) ).",
      "APPEND lcl=>get( )-txt(len) TO rows.",
      "INSERT lcl=>get( )-txt(len) INTO rows INDEX 1.",
    ]) {
      expect(runProgram(program(statement)).length).to.equal(1, statement);
    }
  });
});
