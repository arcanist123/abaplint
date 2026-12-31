import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Table} from "../../../src/objects";
import {runMulti} from "./syntax";

type File = {filename: string, contents: string};

function xml(filename: string, values: string): File {
  return {filename, contents: `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
${values}
  </asx:values>
 </asx:abap>
</abapGit>`};
}

function tabl(name: string, fields: string[], category = "TRANSP", header = ""): File {
  return xml(name.toLowerCase() + ".tabl.xml", `<DD02V><TABNAME>${name}</TABNAME><TABCLASS>${category}</TABCLASS>${header}</DD02V>
<DD03P_TABLE>
${fields.map(f => `<DD03P>${f}</DD03P>`).join("\n")}
</DD03P_TABLE>`);
}

function struct(name: string, fields: string[]): File {
  return tabl(name, fields, "INTTAB");
}

function dtel(name: string, domain: string): File {
  return xml(name.toLowerCase() + ".dtel.xml",
             `<DD04V><ROLLNAME>${name}</ROLLNAME><DOMNAME>${domain}</DOMNAME><REFKIND>D</REFKIND></DD04V>`);
}

function doma(name: string, datatype: string): File {
  return xml(name.toLowerCase() + ".doma.xml",
             `<DD01V><DOMNAME>${name}</DOMNAME><DATATYPE>${datatype}</DATATYPE><LENG>000003</LENG></DD01V>`);
}

const KEY = "<KEYFLAG>X</KEYFLAG>";
const CLIDEP = "<CLIDEP>X</CLIDEP>";

function char(name: string, key = "", length = "000001"): string {
  return `<FIELDNAME>${name}</FIELDNAME>${key}<DATATYPE>CHAR</DATATYPE><LENG>${length}</LENG>`;
}

function clnt(name: string, key = ""): string {
  return `<FIELDNAME>${name}</FIELDNAME>${key}<DATATYPE>CLNT</DATATYPE><LENG>000003</LENG>`;
}

function element(name: string, rollname: string, key = ""): string {
  return `<FIELDNAME>${name}</FIELDNAME>${key}<ROLLNAME>${rollname}</ROLLNAME><COMPTYPE>E</COMPTYPE>`;
}

function include(structure: string, fieldname = ".INCLUDE", group = "", key = KEY): string {
  const groupname = group === "" ? "" : `<GROUPNAME>${group}</GROUPNAME>`;
  return `<FIELDNAME>${fieldname}</FIELDNAME>${key}<PRECFIELD>${structure}</PRECFIELD>${groupname}<COMPTYPE>S</COMPTYPE>`;
}

const files = [
  doma("ZDCLNT", "CLNT"),
  doma("ZDCHAR", "CHAR"),
  dtel("ZECLNT", "ZDCLNT"),
  dtel("ZECHAR", "ZDCHAR"),
  dtel("ZENODOMA", "VOIDDOMA"),

  struct("ZKEY", [clnt("CLNT"), char("K")]),
  struct("ZNEST", [include("ZKEY", ".INCLUDE", "G", ""), char("L")]),
  struct("ZKEYMANDT", [clnt("MANDT"), char("K")]),
  struct("ZKEYELEM", [element("CL", "ZECLNT"), char("K")]),
  struct("ZKEYCHAR", [char("CLIENT", "", "000003"), char("K")]),
  struct("ZKEYVOID", [element("CL", "VOIDDTEL"), char("K")]),

  tabl("ZINCL", [include("ZKEY"), char("D")]),
  tabl("ZGROUP", [include("ZNEST", ".INCLUDE", "H"), char("D")]),
  tabl("ZSUFFIX", [include("ZNEST", ".INCLU-_X", "S"), char("D")]),
  tabl("ZMANDTSUF", [include("ZKEYMANDT", ".INCLU-_X"), char("D")]),
  tabl("ZINCLELEM", [include("ZKEYELEM"), char("D")]),
  tabl("ZINCLCHAR", [include("ZKEYCHAR"), char("D")]),
  tabl("ZINCLVOID", [include("ZKEYVOID"), char("D")]),
  tabl("ZELEM", [element("CL", "ZECLNT", KEY), char("K", KEY), char("D")]),
  tabl("ZMANDTELEM", [element("CL", "MANDT", KEY), char("K", KEY), char("D")]),
  tabl("ZELEMCHAR", [element("MANDT", "ZECHAR", KEY), char("K", KEY), char("D")]),
  tabl("ZELEMVOID", [element("CL", "VOIDDTEL", KEY), char("K", KEY), char("D")]),
  tabl("ZELEMDOMA", [element("CL", "ZENODOMA", KEY), char("K", KEY), char("D")]),
  tabl("ZVOIDFLAG", [element("CL", "VOIDDTEL", KEY), char("K", KEY), char("D")], "TRANSP", CLIDEP),
  tabl("ZVOIDNAME", [element("MANDT", "VOIDDTEL", KEY), char("K", KEY), char("D")]),
  tabl("ZCHAR", [char("CLIENT", KEY, "000003"), char("K", KEY), char("D")]),
  tabl("ZSECOND", [char("K", KEY), include("ZKEYMANDT", ".INCLU-_X"), char("D")]),
  tabl("ZNOCLIENT", [char("K", KEY), char("D")]),
  tabl("ZONLY", [clnt("CL", KEY), char("K")]),
  tabl("ZVOIDFIRST", [include("VOIDED"), char("K", KEY), char("D")]),
];

describe("syntax.ts, the client field is the first key field if it has the type CLNT", () => {
  const reg = new Registry().addFiles(files.map(f => new MemoryFile(f.filename, f.contents))).parse();

  // the client field, and if the table is client-dependent
  const clients: [string, string | undefined, boolean | undefined][] = [
    ["ZINCL", "CLNT", true],
    ["ZGROUP", "CLNT", true],
    ["ZSUFFIX", "CLNT_X", true],
    ["ZMANDTSUF", "MANDT_X", true],
    ["ZINCLELEM", "CL", true],
    ["ZINCLCHAR", undefined, false],
    ["ZINCLVOID", undefined, undefined],
    ["ZELEM", "CL", true],
    ["ZMANDTELEM", "CL", true],
    ["ZELEMCHAR", undefined, false],
    ["ZELEMVOID", undefined, undefined],
    ["ZELEMDOMA", undefined, undefined],
    ["ZVOIDFLAG", "CL", true],
    ["ZVOIDNAME", "MANDT", undefined],
    ["ZCHAR", undefined, false],
    ["ZSECOND", undefined, false],
    ["ZNOCLIENT", undefined, false],
    ["ZONLY", "CL", true],
    ["ZVOIDFIRST", undefined, undefined],
  ];
  for (const [name, field, dependent] of clients) {
    it("client field of " + name, () => {
      const table = reg.getObject("TABL", name) as Table;
      expect(table.getClientField(reg)).to.equal(field);
      expect(table.isClientDependent(reg)).to.equal(dependent);
    });
  }

  function first(list: string, source: string, where: string): string | undefined {
    const contents = `TYPES: BEGIN OF ty, x TYPE c LENGTH 1, END OF ty.
DATA t TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
SELECT ${list} FROM ${source} FOR ALL ENTRIES IN @t WHERE ${where} = @t-x
  ORDER BY PRIMARY KEY INTO TABLE @DATA(r).`;
    return runMulti([...files, {filename: "zfoobar.prog.abap", contents}])[0]?.getMessage();
  }

  // the field list, the table, and the field for the condition
  const valid: [string, string, string][] = [
    ["k", "zincl", "k"],
    ["clnt, k", "zincl", "k"],
    ["k, l", "zgroup", "k"],
    ["k_x, l_x", "zsuffix", "k_x"],
    ["k_x", "zmandtsuf", "k_x"],
    ["k", "zinclelem", "k"],
    ["client, k", "zinclchar", "k"],
    ["k", "zelem", "k"],
    ["k", "zmandtelem", "k"],
    ["mandt, k", "zelemchar", "k"],
    // the type of the first key field is not known
    ["k", "zinclvoid", "k"],
    ["k", "zelemvoid", "k"],
    ["k", "zelemdoma", "k"],
    ["k", "zvoidflag", "k"],
    ["k", "zvoidname", "k"],
    ["client, k", "zchar", "k"],
    ["k, mandt_x, k_x", "zsecond", "k"],
    ["k", "zonly", "k"],
  ];
  for (const [list, source, where] of valid) {
    it(`SELECT ${list} FROM ${source}`, () => {
      expect(first(list, source, where)).to.equal(undefined);
    });
  }

  const invalid: [string, string, string, string][] = [
    ["d", "zincl", "k", "k"],
    ["clnt", "zincl", "k", "k"],
    ["k", "zgroup", "k", "l"],
    ["l_x", "zsuffix", "k_x", "k_x"],
    ["d", "zelem", "k", "k"],
    ["d", "zelemvoid", "k", "k"],
    // only the name is that of a client field
    ["k", "zinclchar", "k", "client"],
    ["k", "zelemchar", "k", "mandt"],
    ["k", "zchar", "k", "client"],
    // not the first key field
    ["k, k_x", "zsecond", "k", "mandt_x"],
    ["d", "znoclient", "k", "k"],
  ];
  for (const [list, source, where, missing] of invalid) {
    it(`error, SELECT ${list} FROM ${source}`, () => {
      expect(first(list, source, where)).to.match(new RegExp(`the field list must contain the primary key, missing ${missing}$`));
    });
  }
});
