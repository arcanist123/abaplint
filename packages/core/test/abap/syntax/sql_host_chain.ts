import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {StructureType, TableType, VoidType} from "../../../src/abap/types/basic";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";

const table = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <DD02V><TABNAME>ZTAB</TABNAME><DDLANGUAGE>E</DDLANGUAGE>
   <TABCLASS>TRANSP</TABCLASS><DDTEXT>Table</DDTEXT><CONTFLAG>A</CONTFLAG></DD02V>
  <DD03P_TABLE>
   <DD03P><FIELDNAME>F</FIELDNAME><KEYFLAG>X</KEYFLAG><INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><NOTNULL>X</NOTNULL>
    <DATATYPE>CHAR</DATATYPE><LENG>000010</LENG></DD03P>
   <DD03P><FIELDNAME>N</FIELDNAME><INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG></DD03P>
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

const filename = "zfoo.prog.abap";

const declarations = `
TYPES: BEGIN OF ty,
         c TYPE c LENGTH 3,
         n TYPE i,
         d TYPE p LENGTH 5 DECIMALS 2,
         x TYPE x LENGTH 4,
         t TYPE n LENGTH 5,
       END OF ty.
DATA: BEGIN OF chars,
        a TYPE c LENGTH 3,
        b TYPE c LENGTH 7,
      END OF chars.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA ref TYPE REF TO ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
CONSTANTS two TYPE i VALUE 2.
DATA struc TYPE ty.
DATA ref TYPE REF TO ty.
DATA rr LIKE REF TO ref.
DATA num TYPE REF TO i.
DATA chars_ref LIKE REF TO chars.
DATA c TYPE c LENGTH 5.
DATA t TYPE n LENGTH 5.
DATA dat TYPE d.
DATA tim TYPE t.
DATA str TYPE string.
DATA off TYPE i.
FIELD-SYMBOLS <ref> TYPE REF TO ty.
FIELD-SYMBOLS <struc> TYPE ty.
`;

function run(statement: string): {messages: string[], scope: ISpaghettiScopeNode | undefined} {
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version: "v816"}, rules: {parser_error: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile(filename, "REPORT zfoo." + declarations + statement));
  reg.addFile(new MemoryFile("ztab.tabl.xml", table)).parse();
  const messages = reg.findIssues().map(i => i.getMessage());
  const spaghetti = new SyntaxLogic(reg, reg.getObject("PROG", "ZFOO") as ABAPObject).run().spaghetti;
  return {messages, scope: spaghetti.lookupPosition(new Position(1, 1), filename)};
}

/** the type of the column "u" */
function columnType(field: string): string | undefined {
  const {messages, scope} = run(`SELECT f, ${field} AS u FROM ztab INTO TABLE @DATA(result).`);
  expect(messages, field).to.deep.equal([]);
  const type = scope?.findVariable("result")?.getType();
  const row = type instanceof TableType ? type.getRowType() : undefined;
  const column = row instanceof StructureType ? row.getComponentByName("u") : undefined;
  expect(column, field).to.not.equal(undefined);
  return column instanceof VoidType ? "void" : column?.toABAP();
}

describe("syntax, SELECT list, host variables with a dereferencing or an offset and length", () => {
  const types: [string, string][] = [
    ["@num->*", "i"],
    ["@ref->*-c", "c LENGTH 3"],
    ["@ref->*-n", "i"],
    ["@ref->*-d", "p LENGTH 5 DECIMALS 2"],
    ["@ref->*-x", "x LENGTH 4"],
    ["@ref->*-t", "n LENGTH 5"],
    ["@rr->*->c", "c LENGTH 3"],
    ["@rr->*->*-c", "c LENGTH 3"],
    ["@<ref>->*-c", "c LENGTH 3"],
    ["@lcl=>ref->*-c", "c LENGTH 3"],
    ["@c(1)", "c LENGTH 1"],
    ["@c+1", "c LENGTH 4"],
    ["@c+1(1)", "c LENGTH 1"],
    ["@c(*)", "c LENGTH 5"],
    ["@c+1(*)", "c LENGTH 4"],
    ["@c+two(two)", "c LENGTH 2"],
    ["@struc-c(1)", "c LENGTH 1"],
    ["@<struc>-c(1)", "c LENGTH 1"],
    ["@ref->c+1(1)", "c LENGTH 1"],
    ["@ref->*-c+1(1)", "c LENGTH 1"],
    ["@lcl=>ref->c+1(1)", "c LENGTH 1"],
    ["@ref->*-x+1(2)", "x LENGTH 2"],
    ["@t(2)", "n LENGTH 2"],
    ["@dat(4)", "n LENGTH 4"],
    ["@dat(8)", "d"],
    ["@tim(2)", "n LENGTH 2"],
    ["@str+1(2)", "string"],
    ["@off+0", "i"],
    ["@( ref->*-c )", "c LENGTH 3"],
    ["( @c(1) )", "c LENGTH 1"],
    ["- @num->*", "i"],
    ["n - @ref->*-n", "i"],
    ["@ref->*-n - 1", "i"],
    ["@num->* - n", "i"],
    ["@num->* * 2", "i"],
    ["( @num->* + 1 ) * 2", "i"],
    ["f && @ref->*-c", "c LENGTH 13"],
    ["@c(2) && @c+1(1)", "c LENGTH 3"],
    ["CASE @c(1) WHEN @ref->*-c THEN @num->* ELSE @ref->*-n END", "i"],
    ["CASE f WHEN @c(1) THEN @c(1) ELSE @c+1(2) END", "c LENGTH 2"],
    ["@c+off(1)", "c LENGTH 1"],
    ["@c+ref->n(1)", "c LENGTH 1"],
    ["coalesce( f, @c+off(1) )", "c LENGTH 10"],
    // the length is not known
    ["@c+off", "void"],
    ["@c+off(*)", "void"],
    ["@c(off)", "void"],
    ["@c+1(off)", "void"],
    ["coalesce( f, @c(off) )", "void"],
  ];
  for (const [field, type] of types) {
    it(`${field}, ${type}`, () => {
      expect(columnType(field)).to.equal(type);
    });
  }

  it("a part of a structure is no structure", () => {
    for (const field of ["@chars(1)", "@chars+1(4)", "@chars+1", "@chars+1(*)", "@chars_ref->*+1(4)", "@struc(2)"]) {
      expect(columnType(field)).to.match(/^void$|^c LENGTH \d+$/);
    }
  });

  it("one unnamed column", () => {
    const {messages, scope} = run("SELECT @num->* FROM ztab INTO TABLE @DATA(result).");
    expect(messages).to.deep.equal([]);
    expect((scope?.findVariable("result")?.getType() as TableType).getRowType().toABAP()).to.equal("i");
  });

  const selects = [
    "SELECT f, $ AS u FROM ztab INTO TABLE @DATA(result).",
    "SELECT $ AS u FROM ztab INTO TABLE @DATA(result).",
    "SELECT FROM ztab FIELDS $ AS u, f INTO TABLE @DATA(result).",
    "SELECT SINGLE $ AS u FROM ztab INTO @DATA(result).",
    "SELECT SINGLE f, $ AS u FROM ztab INTO (@DATA(result), @DATA(second)).",
    "SELECT $ AS u FROM ztab INTO @DATA(result).\nENDSELECT.",
    "SELECT f, $ AS u FROM ztab INTO @DATA(result).\nENDSELECT.",
    "SELECT f, $ AS u FROM ztab UNION SELECT f, f AS u FROM ztab INTO TABLE @DATA(result).",
    "SELECT f, f AS u FROM ztab UNION SELECT f, $ AS u FROM ztab INTO TABLE @DATA(result).",
    "SELECT f FROM ztab WHERE f IN ( SELECT $ AS u FROM ztab ) INTO TABLE @DATA(result).",
    "SELECT f, CASE $ WHEN 'A' THEN 1 END AS u FROM ztab INTO TABLE @DATA(result).",
    "SELECT f, CASE f WHEN $ THEN 1 END AS u FROM ztab INTO TABLE @DATA(result).",
    "WITH +a AS ( SELECT f, $ AS u FROM ztab ) SELECT f FROM +a INTO TABLE @DATA(result).",
  ];
  const wrong: [string, RegExp][] = [
    ["@nope->*", /"nope" not found/],
    ["@nope(1)", /"nope" not found/],
    ["@c+nope(1)", /"nope" not found/],
    ["@ref->*-nope", /nope/i],
    ["@ref->nope(1)", /nope/i],
    ["@struc-nope(1)", /nope/i],
    ["@c->*", /./],
    ["@num->*-n", /./],
    ["@c+9(1)", /Offset 9/],
    ["@c(9)", /Length 9/],
    ["@off(1)", /substrings/],
    ["@off+1", /substrings/],
  ];
  for (const select of selects) {
    it("fine: " + select, () => {
      for (const field of ["@ref->*-c", "@c(1)", "@struc-c+1(1)", "@<ref>->*-c"]) {
        expect(run(select.replace("$", field)).messages, field).to.deep.equal([]);
      }
    });

    it("wrong, reported once: " + select, () => {
      for (const [field, message] of wrong) {
        const {messages} = run(select.replace("$", field));
        expect(messages.length, field + messages.join()).to.equal(1);
        expect(messages[0], field).to.match(message);
      }
    });
  }

  it("the variables are read", () => {
    const {scope} = run("SELECT f, @ref->*-c AS u, @c+off(two) AS v FROM ztab INTO TABLE @DATA(result).");
    const reads = scope?.getData().references
      .filter(r => r.referenceType === ReferenceType.DataReadReference).map(r => r.position.getName().toLowerCase());
    for (const name of ["ref", "c", "off", "two"]) {
      expect(reads).to.include(name);
    }
  });

  it("the same without a blank behind the commas", () => {
    const behindComma = selects.map(s => s.replace(/, /g, ","))
      .concat("SELECT f,coalesce( f,$ ) AS u,round( n,-2 ) AS v FROM ztab INTO TABLE @DATA(result).");
    for (const select of behindComma) {
      for (const field of ["@c", "@struc-c", "@ref->*-c", "@c+1(1)"]) {
        expect(run(select.replace("$", field)).messages, select + field).to.deep.equal([]);
      }
      const {messages} = run(select.replace("$", "@nope"));
      expect(messages.length, select + messages.join()).to.equal(1);
      expect(messages[0], select).to.match(/"nope" not found/);
    }

    const {scope} = run("SELECT f,@c AS u,replace( f,@str,@struc-c ) AS v FROM ztab INTO TABLE @DATA(result).");
    const reads = scope?.getData().references
      .filter(r => r.referenceType === ReferenceType.DataReadReference).map(r => r.position.getName().toLowerCase());
    for (const name of ["c", "str", "struc"]) {
      expect(reads).to.include(name);
    }
  });
});
