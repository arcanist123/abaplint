import {expect} from "chai";
import {runProgram} from "./syntax";

const setup = `
TYPES c3 TYPE c LENGTH 3.
TYPES n3 TYPE n LENGTH 3.
TYPES x2 TYPE x LENGTH 2.
TYPES p5 TYPE p LENGTH 5 DECIMALS 2.
TYPES ref_c3 TYPE REF TO c3.
TYPES ref_ref_c3 TYPE REF TO ref_c3.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS c3 IMPORTING i TYPE c3.
    CLASS-METHODS i IMPORTING i TYPE i.
    CLASS-METHODS ref_c3 IMPORTING i TYPE ref_c3.
    CLASS-METHODS ref_n3 IMPORTING i TYPE REF TO n3.
    CLASS-METHODS ref_string IMPORTING i TYPE REF TO string.
    CLASS-METHODS ref_data IMPORTING i TYPE REF TO data.
    CLASS-METHODS ref_ref_c3 IMPORTING i TYPE ref_ref_c3.
    CLASS-METHODS change_ref_c3 CHANGING c TYPE ref_c3.
    CLASS-METHODS change_ref_data CHANGING c TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD c3.
  ENDMETHOD.
  METHOD i.
  ENDMETHOD.
  METHOD ref_c3.
  ENDMETHOD.
  METHOD ref_n3.
  ENDMETHOD.
  METHOD ref_string.
  ENDMETHOD.
  METHOD ref_data.
  ENDMETHOD.
  METHOD ref_ref_c3.
  ENDMETHOD.
  METHOD change_ref_c3.
  ENDMETHOD.
  METHOD change_ref_data.
  ENDMETHOD.
ENDCLASS.
DATA c1 TYPE c LENGTH 1.
DATA c3 TYPE c3.
DATA n3 TYPE n3.
DATA x2 TYPE x2.
DATA p5 TYPE p5.
DATA str TYPE string.
DATA int TYPE i.
DATA dat TYPE d.
DATA ref_c1 LIKE REF TO c1.
DATA ref_c3 TYPE REF TO c3.
DATA ref_n3 TYPE REF TO n3.
DATA ref_x2 TYPE REF TO x2.
DATA ref_p5 TYPE REF TO p5.
DATA ref_str TYPE REF TO string.
DATA ref_data TYPE REF TO data.
DATA ref_ref_c3 TYPE REF TO ref_c3.
DATA tab TYPE STANDARD TABLE OF c3 WITH DEFAULT KEY.
`;

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

const form = (typing: string, body: string) => `
FORM foo USING q ${typing}.
  ${body}
ENDFORM.`;

const method = (typing: string, body: string) => `
CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING q ${typing}.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD foo.
    ${body}
  ENDMETHOD.
ENDCLASS.`;

const fieldSymbol = (typing: string, body: string) => `
FORM foo.
  FIELD-SYMBOLS <g> ${typing}.
  ${body.replace(/\bq\b/g, "<g>")}
ENDFORM.`;

const program = (typing: string, body: string) => `
FIELD-SYMBOLS <g> ${typing}.
${body.replace(/\bq\b/g, "<g>")}`;

const sources = {"FORM parameter": form, "method parameter": method, "field symbol": fieldSymbol, "global field symbol": program};

// the data objects that fit, each as a reference too
const fitting: {[type: string]: string[]} = {c: ["c1", "c3"], n: ["n3"], x: ["x2"], p: ["p5"]};
const objects = Object.values(fitting).flat();

describe("syntax, FIELD-SYMBOLS LIKE REF TO something of a generic type", () => {
  for (const [name, build] of Object.entries(sources)) {
    for (const [type, fits] of Object.entries(fitting)) {
      it(`ok, LIKE REF TO a ${name} TYPE ${type}`, () => {
        for (const object of fits) {
          expect(run(build("TYPE " + type, `FIELD-SYMBOLS <r> LIKE REF TO q.
  ASSIGN ref_${object} TO <r>.
  <r> = ref_${object}.
  ref_${object} = <r>.
  <r> = REF #( ${object} ).
  <r> = REF #( <r>->* ).
  GET REFERENCE OF ${object} INTO <r>.
  ref_${object} = REF #( <r>->* ).
  GET REFERENCE OF <r>->* INTO ref_${object}.
  ref_data = <r>.
  ${object} = <r>->*.
  <r>->* = ${object}.`)), object).to.deep.equal([]);
        }
      });

      it(`error, a reference of another type for LIKE REF TO a ${name} TYPE ${type}`, () => {
        for (const object of [...objects, "str", "int", "dat"].filter(o => fits.includes(o) === false)) {
          for (const statement of [`<r> = REF #( ${object} ).`, `GET REFERENCE OF ${object} INTO <r>.`]) {
            const issues = run(build("TYPE " + type, "FIELD-SYMBOLS <r> LIKE REF TO q.\n" + statement));
            expect(issues.length, statement).to.equal(1);
            expect(issues[0], statement).to.contain(`does not fit the type "REF TO ${type}`);
          }
        }
      });

      for (const declaration of ["DATA r", "STATICS r", "TYPES r", "DATA: BEGIN OF s, a"]) {
        if (build === program && declaration === "STATICS r") {
          continue;
        }
        it(`error, ${declaration} LIKE REF TO a ${name} TYPE ${type}`, () => {
          const end = declaration.includes("BEGIN") ? ", END OF s." : ".";
          expect(run(build("TYPE " + type, `${declaration} LIKE REF TO q${end}`))[0]).to.contain("is generic");
        });
      }
    }

    for (const type of ["clike", "csequence", "xsequence", "simple", "numeric", "decfloat", "any", "data",
      "ANY TABLE", "STANDARD TABLE"]) {
      it(`error, LIKE REF TO a ${name} TYPE ${type}`, () => {
        expect(run(build("TYPE " + type, "FIELD-SYMBOLS <r> LIKE REF TO q."))).to.not.deep.equal([]);
      });
    }
  }

  const withRef = (body: string) => fieldSymbol("TYPE c", `FIELD-SYMBOLS <x> TYPE x.
  FIELD-SYMBOLS <r> LIKE REF TO q.
  FIELD-SYMBOLS <x_ref> LIKE REF TO <x>.
  FIELD-SYMBOLS <r_ref> LIKE REF TO <r>.
  ${body}`);

  // the length behind the reference is only known at runtime
  for (const statement of [
    "lcl=>ref_c3( <r> ).",
    "lcl=>ref_data( <r> ).",
    "lcl=>change_ref_c3( CHANGING c = <r> ).",
    "lcl=>c3( <r>->* ).",
    "lcl=>c3( <r>->*+1(2) ).",
    "lcl=>ref_ref_c3( <r_ref> ).",
    "lcl=>ref_c3( <r_ref>->* ).",
    "ASSIGN ref_ref_c3 TO <r_ref>.",
    "ASSIGN <r>->* TO <g>.",
    "str = <r>->*+1(2).",
    "str = <r>->*+5(2).",
    "<r>->*+1(2) = str.",
    "str = <x_ref>->*+1(1).",
    "CREATE DATA <r> TYPE c LENGTH 5.",
    "APPEND <r>->* TO tab.",
    "INSERT <r>->* INTO TABLE tab.",
    "READ TABLE tab INDEX 1 REFERENCE INTO <r>.",
    "LOOP AT tab REFERENCE INTO <r>. ENDLOOP.",
    "IF <r>->* = c3 AND <r> IS BOUND. ENDIF.",
    "DATA(inline) = <r>. lcl=>ref_c3( inline ).",
    "DATA copy LIKE <r>. copy = ref_c3. lcl=>ref_c3( copy ).",
    "FIELD-SYMBOLS <copy> LIKE <r>. ASSIGN ref_c3 TO <copy>.",
    "ASSIGN <r> TO FIELD-SYMBOL(<inline>). lcl=>ref_c3( <inline> ).",
  ]) {
    it("ok, " + statement, () => {
      expect(run(withRef(statement))).to.deep.equal([]);
    });
  }

  for (const statement of [
    "lcl=>ref_n3( <r> ).",
    "lcl=>ref_string( <r> ).",
    "lcl=>ref_c3( <x_ref> ).",
    "lcl=>change_ref_data( CHANGING c = <r> ).",
    "<r> = NEW string( ).",
    "DATA copy LIKE <r>->*.",
  ]) {
    it("error, " + statement, () => {
      expect(run(withRef(statement)).length).to.equal(1);
    });
  }

  it("error, a reference to a parameter without a length for another type", () => {
    expect(run(form("TYPE c", "ref_n3 = REF #( q ).")))
      .to.deep.equal([`The type "REF TO c" of a reference to "q" does not fit the type "REF TO n LENGTH 3" of REF #( )`]);
  });

  // these can be of type c at runtime
  for (const type of ["clike", "csequence", "simple", "any", "data"]) {
    it(`ok, a reference to a field symbol TYPE ${type}`, () => {
      expect(run(withRef(`FIELD-SYMBOLS <generic> TYPE ${type}.
  <r> = REF #( <generic> ).
  GET REFERENCE OF <generic> INTO <r>.`))).to.deep.equal([]);
    });
  }

  it("LIKE REF TO a field symbol with a length keeps the length", () => {
    const body = (object: string) => fieldSymbol("TYPE c3", `FIELD-SYMBOLS <r> LIKE REF TO q.\n  <r> = REF #( ${object} ).`);
    expect(run(body("c3"))).to.deep.equal([]);
    expect(run(body("c1")).length).to.equal(1);
  });
});
