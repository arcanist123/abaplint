import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

// helpers for the tests of the escape character, the code is checked with and without it

function field(name: string, type: string): string {
  return `<DD03P><FIELDNAME>${name}</FIELDNAME>${type}</DD03P>`;
}

const CHAR = "<INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>";
const INT4 = "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>";

function table(name: string): MemoryFile {
  return new MemoryFile(name.toLowerCase() + ".tabl.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <DD02V><TABNAME>${name}</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>TRANSP</TABCLASS></DD02V>
  <DD03P_TABLE>${field("F", "<KEYFLAG>X</KEYFLAG>" + CHAR)}${field("N", INT4)}${field("M", INT4)}</DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`);
}

const TOP = `REPORT zfoobar.
TYPES: BEGIN OF ty_sub, a TYPE i, b TYPE c LENGTH 4, END OF ty_sub.
TYPES: BEGIN OF ty_row, a TYPE i, b TYPE i, where TYPE i, str TYPE string, s TYPE ty_sub, END OF ty_row.
TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES ty_sorted TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY a.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA at TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA row TYPE ty_row.
DATA row2 TYPE ty_row.
DATA rows TYPE ty_rows.
DATA sorted TYPE ty_sorted.
DATA objs TYPE STANDARD TABLE OF REF TO lcl WITH DEFAULT KEY.
DATA obj TYPE REF TO lcl.
DATA ints TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA int TYPE i.
`;

/** the program with the database tables ZTAB and ZTAB2, everything that is not found is reported */
export function parse(abap: string): Registry {
  const config = Config.getDefault(Version.v816).get();
  config.rules = {"check_syntax": true, "parser_error": true, "unknown_types": true};
  config.syntax.errorNamespace = ".";
  return new Registry(new Config(JSON.stringify(config)))
    .addFiles([new MemoryFile("zfoobar.prog.abap", TOP + abap), table("ZTAB"), table("ZTAB2")]).parse() as Registry;
}

export function run(abap: string): string[] {
  return parse(abap).findIssues().map(i => i.getMessage());
}

/** the names and types of everything that is declared, and the references */
export function scope(abap: string): string[] {
  const reg = parse(abap);
  const logic = new SyntaxLogic(reg, reg.getObject("PROG", "ZFOOBAR") as ABAPObject).run();
  const ret: string[] = [];
  const walk = (node: ISpaghettiScopeNode) => {
    const data = node.getData();
    for (const list of [data.vars, data.types]) {
      for (const name in list) {
        ret.push(name + " " + list[name].getType().toText(0));
      }
    }
    for (const r of data.references) {
      ret.push(`${r.referenceType} ${r.position.getName()} ${r.resolved?.getName()} ${JSON.stringify(r.extra)}`);
    }
    node.getChildren().forEach(walk);
  };
  walk(logic.spaghetti.getTop());
  return ret;
}

/** the nodes of all statements, without the text of the tokens */
export function nodes(abap: string): string {
  type Tree = {get(): object, getChildren(): readonly Tree[]};
  const dump = (n: Tree): string => n.get().constructor.name + "(" + n.getChildren().map(dump).join() + ")";
  const obj = parse(abap).getObject("PROG", "ZFOOBAR") as ABAPObject;
  return obj.getABAPFiles()[0].getStatements().map(s => dump(s)).join("\n");
}

function without(code: string): string {
  return code.replace(/!/g, "");
}

function title(code: string): string {
  return code.trim().replace(/\s+/g, " ");
}

/** valid code, with the same nodes, names, types and references as without the escape character */
export function same(codes: readonly string[]): void {
  for (const code of codes) {
    it(title(code), () => {
      expect(run(code)).to.deep.equal([]);
      expect(nodes(code)).to.equal(nodes(without(code)));
      expect(scope(code)).to.deep.equal(scope(without(code)));
    });
  }
}

/** an error, with the same message as without the escape character */
export function sameError(codes: readonly string[]): void {
  for (const code of codes) {
    it("error, " + title(code), () => {
      const issues = run(code);
      expect(issues.length).to.equal(1);
      expect(issues).to.deep.equal(run(without(code)));
    });
  }
}

/** the escape character is not possible at this place */
export function invalid(codes: readonly string[]): void {
  for (const code of codes) {
    it("error, " + title(code), () => {
      expect(run(without(code))).to.deep.equal([]);
      expect(run(code)).to.not.deep.equal([]);
    });
  }
}
