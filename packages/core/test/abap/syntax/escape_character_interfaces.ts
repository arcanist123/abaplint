import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Renamer} from "../../../src/objects/rename/renamer";
import {invalid, parse, run, same, sameError} from "./_escape_character_utils";

describe("check_syntax, the escape character in front of the name of an interface", () => {

  const lif = "INTERFACE lif.\n  METHODS im.\n  METHODS in.\n  DATA iat TYPE i.\n  TYPES ity TYPE i.\nENDINTERFACE.\n";

  const implementation = (def: string, name = "foo") => `CLASS ${name} DEFINITION.
  PUBLIC SECTION.
    ${def}
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
  METHOD lif~im.
  ENDMETHOD.
  METHOD lif~in.
  ENDMETHOD.
ENDCLASS.`;

  const abstract = (def: string) => `CLASS foo DEFINITION ABSTRACT.
  PUBLIC SECTION.
    ${def}
ENDCLASS.`;

  same([
    "INTERFACE !lif.\nENDINTERFACE.\nDATA ref TYPE REF TO lif.",
    "INTERFACE !lif.\n  TYPES ty TYPE i.\n  CLASS-DATA at TYPE ty.\nENDINTERFACE.\nDATA var TYPE lif=>ty.\nlif=>at = var.",
    "INTERFACE !lif DEFERRED.\nDATA ref TYPE REF TO lif.\nINTERFACE !lif.\nENDINTERFACE.",
    "INTERFACE !load.\nENDINTERFACE.\nDATA ref TYPE REF TO load.",
    "INTERFACE !lif456789012345678901234567890.\nENDINTERFACE.",
    lif + "INTERFACE !lif LOAD.",
    lif + implementation("INTERFACES !lif."),
    lif + implementation("INTERFACES: !lif."),
    lif + implementation("INTERFACES !lif.\n    ALIASES !im FOR !lif~im.\n    ALIASES !at FOR lif~iat.\n    DATA own LIKE at."),
    lif + implementation("INTERFACES !lif ALL METHODS FINAL."),
    lif + implementation("INTERFACES !lif FINAL METHODS !im in."),
    lif + implementation("INTERFACES !lif DATA VALUES !iat = 2.")
      + "\nDATA ref TYPE REF TO lif.\nDATA inst TYPE REF TO foo.\nref = NEW foo( ).\nref->im( ).\n"
      + "inst = CAST #( ref ).\ninst->lif~im( ).\ninst->lif~iat = 2.",
    lif + abstract("INTERFACES !lif ALL METHODS ABSTRACT."),
    lif + abstract("INTERFACES !lif ABSTRACT METHODS !im !in DATA VALUES !iat = 2."),
    lif + "INTERFACE lif2.\n  INTERFACES !lif.\n  ALIASES im FOR lif~im.\n  ALIASES iat FOR !lif~iat.\nENDINTERFACE.\n"
      + implementation("INTERFACES !lif2 DATA VALUES !lif~iat = 1.")
      + "\nDATA ref TYPE REF TO lif.\nDATA ref2 TYPE REF TO lif2.\nref = ref2.\nref2->im( ).\nref2->iat = 1.",
  ]);

  it("PARTIALLY IMPLEMENTED", () => {
    const code = `CLASS foo DEFINITION FOR TESTING.
  PUBLIC SECTION.
    INTERFACES !lif PARTIALLY IMPLEMENTED.
ENDCLASS.
CLASS foo IMPLEMENTATION.
ENDCLASS.`;
    expect(run(lif + code)).to.deep.equal([]);
  });

  sameError([
    "INTERFACE !lif.\n  INTERFACES !nope.\nENDINTERFACE.",
    abstract("INTERFACES !nope."),
    lif + abstract("INTERFACES !lif DATA VALUES !nope = 2."),
    lif + abstract("INTERFACES !lif DATA VALUES !iat = 2 !iat = 3."),
    lif + abstract("INTERFACES !lif ABSTRACT METHODS !nope."),
  ]);

  invalid([
    "INTERFACE !!lif.\nENDINTERFACE.",
    "INTERFACE ! lif.\nENDINTERFACE.",
    lif + implementation("INTERFACES !!lif."),
    lif + implementation("INTERFACES ! lif."),
    lif + implementation("INTERFACES lif.\n    ALIASES im FOR lif~!im."),
  ]);

  it("the file information has the names without the escape character", () => {
    const info = parse(lif + "INTERFACE !lif2.\n  INTERFACES !lif.\nENDINTERFACE.\n"
      + abstract("INTERFACES !lif ABSTRACT METHODS !im FINAL METHODS !in.")).getFirstObject() as any;
    const file = info.getABAPFiles()[0].getInfo();
    expect(file.listInterfaceDefinitions().map((i: any) => i.name)).to.deep.equal(["lif", "lif2"]);
    expect(file.getInterfaceDefinitionByName("lif2")?.interfaces.map((i: any) => i.name)).to.deep.equal(["LIF"]);
    const implementing = file.getClassDefinitionByName("foo")?.interfaces[0];
    expect(implementing?.name).to.equal("LIF");
    expect(implementing?.abstractMethods).to.deep.equal(["IM"]);
    expect(implementing?.finalMethods).to.deep.equal(["IN"]);
  });

  it("a global interface, and renaming it", () => {
    const reg = new Registry().addFiles([
      new MemoryFile("zif_foo.intf.abap", "INTERFACE !zif_foo PUBLIC.\n  METHODS m.\nENDINTERFACE."),
      new MemoryFile("zcl_foo.clas.abap", `CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES !zif_foo.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
  METHOD zif_foo~m.
  ENDMETHOD.
ENDCLASS.`),
    ]).parse();
    const keys = ["check_syntax", "parser_error", "unknown_types", "implement_methods", "global_class"];
    expect(reg.findIssues().filter(i => keys.includes(i.getKey())).map(i => i.getMessage())).to.deep.equal([]);

    new Renamer(reg).rename("INTF", "zif_foo", "zif_renamed");
    const raw = [...reg.getFiles()].map(f => f.getRaw()).join("\n");
    expect(raw).to.contain("INTERFACE zif_renamed PUBLIC.");
    expect(raw).to.contain("INTERFACES !zif_renamed.");
    expect(raw).to.contain("METHOD zif_renamed~m.");
  });
});

describe("check_syntax, the escape character in front of the name of a program", () => {

  same([
    "PERFORM sub IN PROGRAM !zfoo.",
    "PERFORM sub IN PROGRAM !zfoo IF FOUND.",
    "PERFORM sub IN PROGRAM !zfoo USING int CHANGING row IF FOUND.",
    "PERFORM !sub IN PROGRAM !zfoo ON COMMIT.",
    "PERFORM ('SUB') IN PROGRAM !zfoo IF FOUND.",
    "PERFORM sub(!zfoo).",
    "PERFORM !sub(!zfoo) USING int IF FOUND.",
    "PERFORM: sub(!zfoo), sub IN PROGRAM !zfoo.",
    "SUBMIT !zfoo.",
    "SUBMIT !zfoo WITH p = int AND RETURN.",
    "TYPE-POOLS !abap.",
  ]);

  it("a name like an addition", () => {
    expect(run("PERFORM sub IN PROGRAM !if IF FOUND.")).to.deep.equal([]);
    expect(run("PERFORM sub IN PROGRAM !using USING int.")).to.deep.equal([]);
  });

  sameError([
    "PERFORM sub IN PROGRAM !zfoo USING nope.",
  ]);

  it("no space behind the escape character", () => {
    expect(run("PERFORM sub(! zfoo).").length).to.equal(1);
    expect(run("PERFORM sub IN PROGRAM ! zfoo.").length).to.equal(1);
    expect(run("SUBMIT ! zfoo.").length).to.equal(1);
  });

  const headers = ["REPORT !zfoo.", "REPORT !zfoo NO STANDARD PAGE HEADING.", "PROGRAM !zfoo.", "FUNCTION-POOL !zfoo.", "TYPE-POOL !zfoo."];
  for (const statement of headers) {
    it(statement, () => {
      const names = [statement, statement.replace("!", "")].map(code => {
        const file = new Registry().addFile(new MemoryFile("zfoo.prog.abap", code)).parse().getFirstObject() as any;
        return file.getABAPFiles()[0].getStatements().map((s: any) => s.get().constructor.name);
      });
      expect(names[0]).to.deep.equal(names[1]);
      expect(names[0]).to.not.deep.equal(["Unknown"]);
    });
  }

  const include = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <PROGDIR><NAME>ZINC</NAME><SUBC>I</SUBC></PROGDIR>
 </asx:values></asx:abap></abapGit>`;

  const withInclude = (code: string) => new Registry().addFiles([
    new MemoryFile("zfoo.prog.abap", code),
    new MemoryFile("zinc.prog.abap", "DATA inc TYPE i.\nDEFINE _set.\n  inc = &1.\nEND-OF-DEFINITION.\nFORM sub.\nENDFORM."),
    new MemoryFile("zinc.prog.xml", include),
  ]).parse();

  it("INCLUDE, the variables, macros and subroutines of the include are known", () => {
    const reg = withInclude("REPORT zfoo.\nINCLUDE !zinc.\n_set 2.\ninc = 3.\nPERFORM sub.");
    const keys = ["check_syntax", "parser_error", "check_include"];
    expect(reg.findIssues().filter(i => keys.includes(i.getKey())).map(i => i.getMessage())).to.deep.equal([]);
  });

  it("INCLUDE, not found", () => {
    const reg = withInclude("REPORT zfoo.\nINCLUDE !znope.\nINCLUDE !znope IF FOUND.");
    const issues = reg.findIssues().filter(i => i.getKey() === "check_include" && i.getFilename() === "zfoo.prog.abap");
    expect(issues.map(i => i.getMessage())).to.deep.equal(["Include ZNOPE not found"]);
  });

  it("renaming a program", () => {
    const reg = new Registry().addFiles([
      new MemoryFile("zfoo.prog.abap", "REPORT !zfoo."),
      new MemoryFile("zbar.prog.abap", "REPORT zbar.\nSUBMIT !zfoo.\nPERFORM sub IN PROGRAM !zfoo.\nPERFORM sub(!zfoo)."),
    ]).parse();
    new Renamer(reg).rename("PROG", "zfoo", "zrenamed");
    const raw = [...reg.getFiles()].map(f => f.getRaw()).join("\n");
    expect(raw).to.contain("REPORT zrenamed.");
    expect(raw).to.contain("SUBMIT zrenamed.\nPERFORM sub IN PROGRAM zrenamed.\nPERFORM sub(zrenamed).");
  });
});
