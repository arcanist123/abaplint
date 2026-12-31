import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {IdentifierMeta, TypedIdentifier} from "../../../src/abap/types/_typed_identifier";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {getABAPObjects} from "../../get_abap";
import {runProgram} from "./syntax";

type Files = {[filename: string]: string};

/** the scopes of all objects, without the built-in and global ones at the top */
function scopes(files: Files): ISpaghettiScopeNode[] {
  const reg = new Registry();
  for (const filename of Object.keys(files)) {
    reg.addFile(new MemoryFile(filename, files[filename]));
  }
  reg.parse();

  const ret: ISpaghettiScopeNode[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    ret.push(node);
    node.getChildren().forEach(collect);
  };
  for (const obj of getABAPObjects(reg)) {
    const result = new SyntaxLogic(reg, obj).run();
    expect(result.issues.map(i => i.getMessage())).to.deep.equal([]);
    collect(result.spaghetti.getTop());
  }
  return ret;
}

/** "scope type, scope name, variable" for each scope that lists one of the names, with a "!" if it is not read-only */
function listed(files: Files, names: string[]): string[] {
  const ret: string[] = [];
  for (const node of scopes(files)) {
    const vars = node.getData().vars;
    for (const name of Object.keys(vars).filter(v => names.includes(v.toLowerCase()))) {
      const identifier = node.getIdentifier();
      const readOnly = vars[name].getMeta().includes(IdentifierMeta.AttributeReadOnly);
      ret.push(`${identifier.stype} ${identifier.sname.toLowerCase()} ${name.toLowerCase()}${readOnly ? "" : "!"}`);
    }
  }
  return ret.sort();
}

const program = (contents: string): Files => ({"zfoobar.prog.abap": contents});

describe("syntax.ts, READ-ONLY attributes in the scopes", () => {

  const declarations = `
    DATA ro TYPE i READ-ONLY.
    DATA: c1 TYPE i READ-ONLY, rw TYPE i, c2 TYPE string READ-ONLY.
    DATA tab TYPE STANDARD TABLE OF i READ-ONLY WITH EMPTY KEY.
    DATA: BEGIN OF s READ-ONLY, f TYPE i, END OF s.
    DATA: BEGIN OF srw, f TYPE i, END OF srw.
    CLASS-DATA sro TYPE i READ-ONLY.
    CLASS-DATA: BEGIN OF ss READ-ONLY, f TYPE i, END OF ss.`;
  const instance = ["c1", "c2", "ro", "rw!", "s", "srw!", "tab"];
  const all = [...instance, "sro", "ss"];
  const names = all.map(n => n.replace("!", ""));

  const inClass = (addition: string) => `CLASS zcl DEFINITION${addition}.
  PUBLIC SECTION.${declarations}
    METHODS show.
ENDCLASS.
CLASS zcl IMPLEMENTATION.
  METHOD show.
    CLEAR: ro, c1, tab, s-f, sro, ss-f.
  ENDMETHOD.
ENDCLASS.`;

  for (const [title, files] of [
    ["local", program(inClass(""))],
    ["global", {"zcl.clas.abap": inClass(" PUBLIC")}],
  ] as [string, Files][]) {
    it(title + " class", () => {
      expect(listed(files, names)).to.deep.equal([
        ...all.map(n => "class_definition zcl " + n),
        "class_implementation zcl sro",
        "class_implementation zcl ss",
        ...instance.map(n => "method_instance show " + n),
      ].sort());
    });
  }

  for (const [title, files] of [
    ["local", program(`INTERFACE zif.${declarations}\nENDINTERFACE.`)],
    ["global", {"zif.intf.abap": `INTERFACE zif PUBLIC.${declarations}\nENDINTERFACE.`}],
  ] as [string, Files][]) {
    it(title + " interface", () => {
      expect(listed(files, names)).to.deep.equal(all.map(n => "interface zif " + n).sort());
    });
  }

  it("inherited, of implemented and nested interfaces, and aliases", () => {
    const found = listed(program(`
INTERFACE lifn.
  DATA nro TYPE i READ-ONLY.
  DATA nrw TYPE i.
ENDINTERFACE.
INTERFACE lif.
  INTERFACES lifn.
  ALIASES an FOR lifn~nro.
  CLASS-DATA iro TYPE i READ-ONLY.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES aro FOR lif~iro.
    DATA ro TYPE i READ-ONLY.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
CLASS sub DEFINITION INHERITING FROM lcl.
ENDCLASS.
CLASS sub IMPLEMENTATION.
ENDCLASS.`), ["nro", "nrw", "iro", "ro", "an", "aro", "lifn~nro", "lifn~nrw", "lif~iro", "lif~an"]);
    expect(found.filter(f => f.endsWith("!") && f.includes("nrw") === false)).to.deep.equal([]);
    for (const expected of [
      "interface lifn nro",
      "interface lifn nrw!",
      "interface lif iro",
      "interface lif an",
      "interface lif lifn~nro",
      "class_definition lcl ro",
      "class_definition lcl aro",
      "class_definition lcl lif~iro",
      "class_definition lcl lif~an",
      "class_definition lcl lifn~nro",
      "class_definition lcl lifn~nrw!",
      "class_implementation lcl aro",
      "class_implementation lcl lif~iro",
      "class_implementation lcl lifn~nro",
      "class_definition sub ro",
      "class_definition sub aro",
      "class_definition sub lif~iro",
      "class_implementation sub ro",
      "class_implementation sub aro",
      "class_implementation sub lifn~nro",
    ]) {
      expect(found).to.include(expected);
    }
  });

  it("all scopes and the references give the same attribute", () => {
    const nodes = scopes(program(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA ro TYPE i READ-ONLY.
    DATA other LIKE ro.
    METHODS show.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD show.
    ro = 2.
    WRITE ro.
  ENDMETHOD.
ENDCLASS.`));
    const vars = nodes.map(n => n.getData().vars["RO"]).filter(v => v !== undefined);
    expect(vars.length).to.equal(2);
    expect(vars[0]).to.equal(vars[1]);

    const references = nodes.flatMap(n => n.getData().references).filter(r => r.position.getName() === "ro");
    expect(references.filter(r => r.referenceType === ReferenceType.DataWriteReference).length).to.equal(1);
    for (const r of references) {
      expect((r.resolved as TypedIdentifier).getMeta()).to.include(IdentifierMeta.AttributeReadOnly);
    }
  });

  describe("writing", () => {
    const build = (where: string, code: string) => {
      const body = (name: string) => `METHOD ${name}.\n${name === where ? code : ""}\nENDMETHOD.`;
      return `
INTERFACE lifn.
  DATA nro TYPE i READ-ONLY.
  CLASS-DATA nsro TYPE i READ-ONLY.
ENDINTERFACE.
INTERFACE lif.
  INTERFACES lifn.
  ALIASES an FOR lifn~nro.
  DATA iro TYPE i READ-ONLY.
  CLASS-DATA isro TYPE i READ-ONLY.
ENDINTERFACE.
CLASS lcl_friend DEFINITION DEFERRED.
CLASS lcl DEFINITION FRIENDS lcl_friend.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES aro FOR lif~iro.
    ALIASES asro FOR lif~isro.${declarations}
    METHODS own.
    CLASS-METHODS stat.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    METHODS sub.
    CLASS-METHODS sstat.
ENDCLASS.
CLASS lcl_friend DEFINITION.
  PUBLIC SECTION.
    METHODS fr IMPORTING o TYPE REF TO lcl.
ENDCLASS.
CLASS lcl_other DEFINITION.
  PUBLIC SECTION.
    METHODS ot IMPORTING o TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
${body("own")}
${body("stat")}
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
${body("sub")}
${body("sstat")}
ENDCLASS.
CLASS lcl_friend IMPLEMENTATION.
${body("fr")}
ENDCLASS.
CLASS lcl_other IMPLEMENTATION.
${body("ot")}
ENDCLASS.`;
    };
    const statics = ["sro", "ss-f", "asro", "lif~isro", "lifn~nsro"];
    const both = ["ro", "c1", "s-f", "tab", "aro", "lif~iro", "lif~an", "lifn~nro", ...statics];
    const clear = (prefix: string, fields: string[]) => fields.map(f => `CLEAR ${prefix}${f}.`).join("\n");

    for (const [where, prefix, fields] of [
      ["own", "", both],
      ["own", "me->", both],
      ["stat", "", statics],
      ["stat", "lcl=>", statics],
      ["sub", "", both],
      ["sub", "me->", both],
      ["sstat", "", statics],
      ["fr", "o->", both],
      ["fr", "lcl=>", statics],
    ] as [string, string, string[]][]) {
      it(`accepted, method ${where}, "${prefix}"`, () => {
        expect(runProgram(build(where, clear(prefix, fields))).map(i => i.getMessage())).to.deep.equal([]);
      });
    }

    for (const field of both) {
      it("reported outside, " + field, () => {
        const messages = runProgram(build("ot", clear("o->", [field]))).map(i => i.getMessage());
        expect(messages.length).to.equal(1);
        expect(messages[0]).to.contain("it is readonly outside of its class");
      });
    }
  });

});
