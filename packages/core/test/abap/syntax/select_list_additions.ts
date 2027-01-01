import {expect} from "chai";
import {getStatements} from "../_utils";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {UnusedVariables} from "../../../src/rules";
import {dtelFieldNoComptype, tablXML} from "../../objects/rename/_ddic_xml";
import {ABAPObject} from "../../../src/objects/_abap_object";

// a transparent table needs a key field
const key = dtelFieldNoComptype("F", "ZF").replace("<ADMINFIELD>", "<KEYFLAG>X</KEYFLAG><ADMINFIELD>");
const ztab = tablXML("ZTAB", [key, dtelFieldNoComptype("G", "ZF")], "TRANSP");

function parse(abap: string) {
  expect(getStatements(abap).some(s => s.get() instanceof Unknown)).to.equal(false);
  const reg = new Registry();
  reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
  reg.addFile(new MemoryFile("ztab.tabl.xml", ztab));
  reg.parse();
  return {reg, obj: reg.getObject("PROG", "ZFOOBAR") as ABAPObject};
}

function run(select: string): string[] {
  const {reg, obj} = parse(`DATA t TYPE STANDARD TABLE OF ztab WITH DEFAULT KEY.
DATA f TYPE ztab-f.
DATA g TYPE ztab-g.
DATA con TYPE c LENGTH 30.
DATA n TYPE i.
CONSTANTS k TYPE i VALUE 5.
${select}.`);
  return new SyntaxLogic(reg, obj).run().issues.map(i => i.getMessage());
}

describe("syntax.ts, SELECT with a list without commas and an addition directly behind it", () => {

  const ok = [
    `SELECT f g CONNECTION (con) FROM ztab INTO TABLE t`,
    `SELECT f g CONNECTION default FROM ztab INTO TABLE t`,
    `SELECT f g BYPASSING BUFFER FROM ztab INTO TABLE t`,
    `SELECT f g BYPASSING BUFFER INTO (f, g) FROM ztab.\nENDSELECT`,
    `SELECT f g PACKAGE SIZE 5 FROM ztab INTO TABLE t.\nENDSELECT`,
    `SELECT f g PACKAGE SIZE k FROM ztab INTO TABLE t.\nENDSELECT`,
    `SELECT f g PACKAGE SIZE n INTO TABLE t FROM ztab.\nENDSELECT`,
    `SELECT SINGLE f g BYPASSING BUFFER FROM ztab INTO (f, g)`,
    `SELECT SINGLE f g CONNECTION (con) INTO (f, g) FROM ztab`,
  ];
  for (const select of ok) {
    it("no issue, " + select, () => {
      expect(run(select)).to.deep.equal([]);
    });
  }

  const unknown = [
    `SELECT f nope CONNECTION (con) FROM ztab INTO TABLE t`,
    `SELECT f nope BYPASSING BUFFER FROM ztab INTO TABLE t`,
    `SELECT f nope PACKAGE SIZE 5 FROM ztab INTO TABLE t.\nENDSELECT`,
    `SELECT f g CONNECTION (nope) FROM ztab INTO TABLE t`,
    `SELECT f g PACKAGE SIZE nope FROM ztab INTO TABLE t.\nENDSELECT`,
    `SELECT SINGLE f g CONNECTION (nope) FROM ztab INTO (f, g)`,
  ];
  for (const select of unknown) {
    it("an unknown name is reported, " + select, () => {
      const issues = run(select);
      expect(issues.length).to.equal(1);
      expect(issues[0].toLowerCase()).to.contain("nope");
    });
  }

  it("the variables of the additions are read", () => {
    const {reg, obj} = parse(`FORM foo.
  DATA con TYPE c LENGTH 30.
  DATA n TYPE i.
  DATA t TYPE STANDARD TABLE OF ztab WITH DEFAULT KEY.
  SELECT f g PACKAGE SIZE n CONNECTION (con) FROM ztab INTO TABLE t.
    WRITE lines( t ).
  ENDSELECT.
ENDFORM.`);
    expect(new UnusedVariables().initialize(reg).run(obj).map(i => i.getMessage())).to.deep.equal([]);
  });

});
