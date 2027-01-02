import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ImplementMethods} from "../../../src/rules/implement_methods";
import {runProgram} from "./syntax";

const abap = (additions: string) => `REPORT zfoo.
INTERFACE lif.
  DATA n TYPE i.
  METHODS m.
  METHODS m2.
ENDINTERFACE.
INTERFACE lip.
  DATA n TYPE i.
  METHODS partially.
  METHODS implemented.
  METHODS m.
ENDINTERFACE.
CLASS lcl DEFINITION ABSTRACT FOR TESTING.
  PUBLIC SECTION.
    INTERFACES: ${additions}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;

function parse(additions: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap(additions))).parse();
  return {reg, prog: reg.getFirstObject()! as ABAPObject};
}

/** the additions of the first interface of the class */
function info(additions: string) {
  const found = parse(additions).prog.getMainABAPFile()!.getInfo().getClassDefinitionByName("lcl")!.interfaces[0];
  return [found.partial, found.allAbstract, found.abstractMethods, found.finalMethods];
}

function missing(additions: string): string[] {
  const {reg, prog} = parse(additions);
  return new ImplementMethods().initialize(reg).run(prog).map(i => i.getMessage());
}

describe("syntax.ts, PARTIALLY IMPLEMENTED with the other additions of INTERFACES", () => {
  const tests: [string, boolean, string[], string[]][] = [
    ["PARTIALLY IMPLEMENTED", false, [], []],
    ["PARTIALLY IMPLEMENTED ABSTRACT METHODS m", false, ["M"], []],
    ["PARTIALLY IMPLEMENTED FINAL METHODS m", false, [], ["M"]],
    ["PARTIALLY IMPLEMENTED ABSTRACT METHODS m FINAL METHODS m2", false, ["M"], ["M2"]],
    ["PARTIALLY IMPLEMENTED FINAL METHODS m2 ABSTRACT METHODS m DATA VALUES n = 1", false, ["M"], ["M2"]],
    ["PARTIALLY IMPLEMENTED DATA VALUES n = 1 ABSTRACT METHODS m FINAL METHODS m2", false, ["M"], ["M2"]],
    ["PARTIALLY IMPLEMENTED ALL METHODS ABSTRACT", true, [], []],
    ["PARTIALLY IMPLEMENTED ALL METHODS FINAL DATA VALUES n = 1", false, [], []],
    ["ALL METHODS ABSTRACT PARTIALLY IMPLEMENTED", true, [], []],
    ["ALL METHODS FINAL PARTIALLY IMPLEMENTED DATA VALUES n = 1", false, [], []],
  ];
  for (const [additions, allAbstract, abstract, final] of tests) {
    it("lif " + additions, () => {
      const chained = `lif ${additions}, lip PARTIALLY IMPLEMENTED`;
      expect(runProgram(abap(chained)).map(i => i.getMessage())).to.deep.equal([]);
      expect(info(chained)).to.deep.equal([true, allAbstract, abstract, final]);
      expect(missing(chained)).to.deep.equal([]);
    });
  }

  it("names of methods behind ABSTRACT METHODS and FINAL METHODS", () => {
    const list = "ABSTRACT METHODS partially implemented";
    expect(runProgram(abap("lip " + list)).map(i => i.getMessage())).to.deep.equal([]);
    expect(info("lip " + list)).to.deep.equal([false, false, ["PARTIALLY", "IMPLEMENTED"], []]);
    expect(missing("lip " + list).length).to.equal(1);
    expect(missing("lip " + list)[0]).to.contain(`"m"`);

    expect(info("lip PARTIALLY IMPLEMENTED " + list)).to.deep.equal([true, false, ["PARTIALLY", "IMPLEMENTED"], []]);
    expect(info("lip FINAL METHODS m PARTIALLY IMPLEMENTED")).to.deep.equal([false, false, [], ["M", "PARTIALLY", "IMPLEMENTED"]]);
  });

  const errors: [string, string][] = [
    ["PARTIALLY IMPLEMENTED ABSTRACT METHODS nope", `Method "nope" not found in interface "lif"`],
    ["PARTIALLY IMPLEMENTED DATA VALUES nope = 1 FINAL METHODS m", `Attribute "nope" not found in interface "lif"`],
    ["ALL METHODS FINAL PARTIALLY IMPLEMENTED DATA VALUES nope = 1", `Attribute "nope" not found in interface "lif"`],
    ["ABSTRACT METHODS m PARTIALLY IMPLEMENTED", `Method "PARTIALLY" not found in interface "lif"`],
  ];
  for (const [additions, expected] of errors) {
    it("error, lif " + additions, () => {
      expect(runProgram(abap("lif " + additions))[0]?.getMessage()).to.equal(expected);
    });
  }

  it("the methods are known in the class and in a subclass", () => {
    const issues = runProgram(abap("lif PARTIALLY IMPLEMENTED ABSTRACT METHODS m DATA VALUES n = 1") + `
CLASS lsub DEFINITION INHERITING FROM lcl FOR TESTING.
  PUBLIC SECTION.
    METHODS lif~m REDEFINITION.
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD lif~m.
    lif~m2( ).
    lif~n = 2.
  ENDMETHOD.
ENDCLASS.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });
});
