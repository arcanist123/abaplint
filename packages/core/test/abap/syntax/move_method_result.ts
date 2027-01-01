import {expect} from "chai";
import {runProgram} from "./syntax";

describe("syntax.ts, MOVE of a method result leaves the conversion to the runtime", () => {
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
TYPES ty_ints TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
TYPES ty_deeps TYPE STANDARD TABLE OF ty_deep WITH DEFAULT KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA int TYPE ty_int.
    CLASS-METHODS get_int IMPORTING val TYPE i OPTIONAL RETURNING VALUE(result) TYPE ty_int.
    CLASS-METHODS get_mix RETURNING VALUE(result) TYPE ty_mix.
    CLASS-METHODS get_deep RETURNING VALUE(result) TYPE ty_deep.
    CLASS-METHODS get_ints RETURNING VALUE(result) TYPE ty_ints.
    CLASS-METHODS get_deeps RETURNING VALUE(result) TYPE ty_deeps.
    CLASS-METHODS get_ref RETURNING VALUE(result) TYPE REF TO ty_int.
    CLASS-METHODS get_obj RETURNING VALUE(result) TYPE REF TO lcl.
    CLASS-METHODS get_str RETURNING VALUE(result) TYPE string.
    CLASS-METHODS get_i RETURNING VALUE(result) TYPE i.
    CLASS-METHODS get_stamp RETURNING VALUE(result) TYPE utclong.
    CLASS-METHODS nothing.
    METHODS inst RETURNING VALUE(result) TYPE ty_int.
    METHODS self RETURNING VALUE(result) TYPE REF TO lcl.
    METHODS inside.
ENDCLASS.
DATA obj TYPE REF TO lcl.
DATA other TYPE REF TO cl_abap_typedescr.
DATA obj_ref TYPE REF TO object.
DATA data_ref TYPE REF TO data.
DATA mix_ref TYPE REF TO ty_mix.
DATA mix TYPE ty_mix.
DATA int TYPE ty_int.
DATA move TYPE ty_mix.
DATA deep TYPE ty_deep.
DATA ints TYPE ty_ints.
DATA rows TYPE STANDARD TABLE OF ty_mix WITH DEFAULT KEY.
DATA head TYPE STANDARD TABLE OF ty_c2 WITH DEFAULT KEY WITH HEADER LINE.
DATA stamp TYPE utclong.
DATA str TYPE string.
DATA xstr TYPE xstring.
DATA txt TYPE c LENGTH 4.
DATA len TYPE i.
CONSTANTS const TYPE i VALUE 2.
FIELD-SYMBOLS <mix> TYPE ty_mix.
FIELD-SYMBOLS <clike> TYPE clike.
CLASS lcl IMPLEMENTATION.
${["get_int", "get_mix", "get_deep", "get_ints", "get_deeps", "get_ref", "get_obj", "get_str", "get_i", "get_stamp", "nothing",
    "inst", "self"].map(m => `  METHOD ${m}.\n  ENDMETHOD.`).join("\n")}
  METHOD inside.
    ${statement.startsWith("inside: ") ? statement.substring(8) : ""}
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
${statement.startsWith("inside: ") ? "" : statement}`;

  const ok = [
    // whatever the types are
    ...["get_int", "get_mix", "get_deep", "get_ints", "get_deeps", "get_ref", "get_obj", "get_str", "get_i", "get_stamp"]
      .flatMap(m => ["txt", "str", "xstr", "len", "mix", "int", "deep", "ints", "rows", "data_ref", "obj_ref", "mix_ref", "stamp"]
        .map(t => `MOVE lcl=>${m}( ) TO ${t}.`)),
    // the target
    ...["txt+1(len)", "txt+1(2)", "txt+len", "mix-a", "mix_ref->*", "mix_ref->a", "head", "ints[]", "<mix>", "<clike>"]
      .map(t => `MOVE lcl=>get_int( ) TO ${t}.`),
    "MOVE lcl=>get_int( ) TO: txt, ints.",
    "MOVE: lcl=>get_int( ) TO txt, lcl=>get_ints( ) TO txt.",
    // the call, and what follows it
    "MOVE lcl=>get_int( 1 ) TO txt.",
    "MOVE lcl=>get_int( val = len ) TO txt.",
    "MOVE obj->inst( ) TO txt.",
    "MOVE obj->self( )->inst( ) TO txt.",
    "MOVE obj->self( ) TO txt.",
    "MOVE obj->self( )->int TO txt.",
    "MOVE obj->self( )->int-a TO ints.",
    "MOVE lcl=>get_int( )-a TO ints.",
    "MOVE lcl=>get_int( )-a(1) TO int.",
    "MOVE lcl=>get_ref( )->* TO txt.",
    "MOVE lcl=>get_ref( )->a TO ints.",
    "inside: MOVE inst( ) TO txt.",
    "inside: MOVE me->inst( ) TO txt.",
    "inside: MOVE get_ints( ) TO txt.",
    // the numeric functions with one argument
    "MOVE strlen( txt ) TO ints.",
    "MOVE lines( ints ) TO mix.",
    "MOVE abs( len ) TO data_ref.",
    // casting
    "MOVE lcl=>get_int( ) ?TO txt.",
    "MOVE lcl=>get_ints( ) ?TO txt.",
    "MOVE lcl=>get_obj( ) ?TO other.",
    "MOVE lcl=>get_int( )-a ?TO ints.",
  ];

  const errors = [
    // the operator compares
    "txt = lcl=>get_int( ).",
    "txt = lcl=>get_ints( ).",
    "txt = lcl=>get_ref( )->*.",
    "txt = obj->self( )->int.",
    "txt = mix = lcl=>get_mix( ).",
    "ints = lcl=>get_int( )-a.",
    "ints = strlen( txt ).",
    "ints = lcl=>get_deeps( ).",
    "move = lcl=>get_int( ).",
    "txt ?= lcl=>get_int( ).",
    "MOVE EXACT lcl=>get_int( ) TO txt.",
    "MOVE EXACT lcl=>get_ints( ) TO txt.",
    // no method result
    "MOVE int TO txt.",
    "MOVE ints TO txt.",
    "MOVE obj->int TO txt.",
    "MOVE int ?TO txt.",
    // not possible behind MOVE, the types are still compared
    "MOVE ( lcl=>get_int( ) ) TO txt.",
    "MOVE NEW lcl( )->inst( ) TO txt.",
    "MOVE NEW lcl( )->int TO txt.",
    "MOVE NEW lcl( ) TO txt.",
    "MOVE CAST lcl( obj_ref )->inst( ) TO txt.",
    "MOVE CAST ty_int( data_ref )->* TO txt.",
    "MOVE CONV ty_int( int ) TO txt.",
    "MOVE VALUE ty_ints( ) TO txt.",
    "MOVE lcl=>get_i( ) + 1 TO ints.",
    "MOVE lcl=>get_str( ) && txt TO ints.",
    "MOVE condense( txt ) TO ints.",
    "MOVE nmax( val1 = 1 val2 = 2 ) TO ints.",
    "MOVE lcl=>get_int( ) TO rows[ 1 ].",
  ];

  const otherErrors = [
    "MOVE lcl=>nothing( ) TO txt.",
    "MOVE obj->nothing( ) TO txt.",
    "MOVE lcl=>unknown( ) TO txt.",
    "MOVE lcl=>get_int( )-unknown TO txt.",
    "MOVE obj->self( )->unknown TO txt.",
    "MOVE lcl=>get_int( ) TO unknown.",
    "MOVE lcl=>get_int( ) TO const.",
    "MOVE lcl=>get_int( val = ints ) TO txt.",
  ];

  for (const statement of ok) {
    it("ok, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
      // an unknown target is only reported in a statement that parses
      const unknown = runProgram(program(statement.replace(/TO(:?) \S+?([.,])( |$)/, "TO$1 unknown_name$2$3")));
      expect(unknown.length).to.equal(1, "does not parse");
      expect(unknown[0].getMessage()).to.contain("unknown_name");
    });
  }

  for (const statement of errors) {
    it("error, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.match(/^Incompatible types|cannot be converted|MOVE EXACT/i);
    });
  }

  for (const statement of otherErrors) {
    it("error, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.not.contain("Incompatible types");
    });
  }
});
