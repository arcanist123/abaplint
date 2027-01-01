import {expect} from "chai";
import {MemoryFile, Registry, SyntaxLogic} from "../../../src";
import {IRegistry} from "../../../src/_iregistry";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";
import {IReference, ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {CharacterType, HexType, IntegerType, NumericType, PackedType, StructureType} from "../../../src/abap/types/basic";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import {ABAPObject} from "../../../src/objects/_abap_object";

/** the generic type of the parameter q of each method of class lcl */
export const GENERIC: {[method: string]: string} = {
  genc: "c", genn: "n", genx: "x", clike: "clike", csequence: "csequence", xsequence: "xsequence", numeric: "numeric",
  decfloat: "decfloat", simple: "simple", any: "any", data: "data", pack: "p", tab: "ANY TABLE",
};
const METHODS = Object.keys(GENERIC);

const DECLARATIONS = `REPORT zfoo.
TYPES: BEGIN OF chl, a TYPE c LENGTH 3, b TYPE d, END OF chl.
TYPES: BEGIN OF mix, a TYPE c LENGTH 3, b TYPE i, END OF mix.
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
TYPES: p5 TYPE p LENGTH 5 DECIMALS 2, c3 TYPE c LENGTH 3.
CLASS cx_root DEFINITION ABSTRACT.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_static_check DEFINITION ABSTRACT INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.
CLASS lcx DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    METHODS constructor IMPORTING q TYPE numeric.
ENDCLASS.
CLASS lcx IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-EVENTS ev EXPORTING VALUE(q) TYPE c.
${METHODS.map(m => `    CLASS-METHODS ${m} IMPORTING q TYPE ${GENERIC[m]}.`).join("\n")}
    CLASS-METHODS val IMPORTING VALUE(q) TYPE c.
    CLASS-METHODS func IMPORTING q TYPE clike RETURNING VALUE(r) TYPE c3.
    CLASS-METHODS fire.
    METHODS constructor IMPORTING q TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
${METHODS.map(m => `  METHOD ${m}.\n  ENDMETHOD.`).join("\n")}
  METHOD val.
  ENDMETHOD.
  METHOD func.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
  METHOD fire.
    RAISE EVENT ev EXPORTING q = CONV #( sy-index ).
  ENDMETHOD.
ENDCLASS.

DATA: i TYPE i, i8 TYPE int8, i1 TYPE zint1, i2 TYPE zint2, f TYPE f, zf TYPE zfltp, d16 TYPE decfloat16, d34 TYPE decfloat34.
DATA: p5 TYPE p5, p8 TYPE p LENGTH 8, p1 TYPE p LENGTH 1, p16 TYPE p LENGTH 16 DECIMALS 3.
DATA: c3 TYPE c3, c4 TYPE c LENGTH 4, c16 TYPE c LENGTH 16, n3 TYPE n LENGTH 3, d TYPE d, t TYPE t, s TYPE string.
DATA: x2 TYPE x LENGTH 2, x5 TYPE x LENGTH 5, xs TYPE xstring, utc TYPE utclong, en TYPE en.
DATA: chl TYPE chl, mix TYPE mix, ref TYPE REF TO i, obj TYPE REF TO lcl.
DATA itab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA head TYPE STANDARD TABLE OF i WITH HEADER LINE.
FIELD-SYMBOLS: <num> TYPE numeric, <c> TYPE c, <x> TYPE x, <any> TYPE any.

START-OF-SELECTION.
`;

function dataElement(name: string, type: string): MemoryFile {
  return new MemoryFile(name + ".dtel.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name.toUpperCase()}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>test</DDTEXT>
    <DATATYPE>${type}</DATATYPE>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`);
}

/** the last program, most tests look at the findings and at the types of the same one */
let last: {code: string, reg: IRegistry} | undefined = undefined;

function registry(code: string): IRegistry {
  if (last?.code === code) {
    return last.reg;
  }
  const reg = new Registry().addFiles([
    new MemoryFile("zfoo.prog.abap", DECLARATIONS + code),
    dataElement("zint1", "INT1"),
    dataElement("zint2", "INT2"),
    dataElement("zfltp", "FLTP"),
  ]).parse();
  const parser = reg.findIssues().filter(f => f.getKey() === "parser_error");
  expect(parser.map(f => f.getMessage()), code).to.deep.equal([]);
  last = {code, reg};
  return reg;
}

/** the findings of check_syntax for statements behind the declarations */
export function check(code: string): string[] {
  return registry(code).findIssues().filter(f => f.getKey() === "check_syntax").map(f => f.getMessage());
}

/** the types each # of the statement behind the declarations stands for */
export function inferredTypes(code: string): string[] {
  const reg = registry(code);
  const references: IReference[] = [];
  const visit = (node: ReturnType<ReturnType<SyntaxLogic["run"]>["spaghetti"]["getTop"]>): void => {
    references.push(...node.getData().references);
    node.getChildren().forEach(visit);
  };
  const program = Array.from(reg.getObjectsByType("PROG"))[0] as ABAPObject;
  visit(new SyntaxLogic(reg, program).run().spaghetti.getTop());

  const row = DECLARATIONS.split("\n").length;
  const ret: string[] = [];
  for (let column = code.indexOf("#") + 1; column > 0; column = code.indexOf("#", column) + 1) {
    const found = references.filter(r => r.referenceType === ReferenceType.InferredType
      && r.position.getStart().getRow() === row
      && r.position.getStart().getCol() === column);
    expect(found.length, code).to.equal(1);
    ret.push(typeName((found[0].resolved as TypedIdentifier).getType()));
  }
  return ret;
}

/** the type the first # in the statement stands for */
export function inferred(code: string): string {
  return inferredTypes(code)[0];
}

function typeName(type: AbstractType): string {
  if (type instanceof CharacterType) {
    return "c" + type.getLength();
  } else if (type instanceof NumericType) {
    return "n" + type.getLength();
  } else if (type instanceof HexType) {
    return "x" + type.getLength();
  } else if (type instanceof PackedType) {
    return `p${type.getLength()}/${type.getDecimals()}`;
  } else if (type instanceof IntegerType) {
    return "int" + type.getBytes();
  } else if (type instanceof StructureType) {
    return "struct";
  }
  return type.constructor.name.replace(/Type$/, "").toLowerCase();
}
