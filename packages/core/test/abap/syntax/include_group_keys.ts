import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Table} from "../../../src/objects";
import {runMulti} from "./syntax";

type File = {filename: string, contents: string};

function tabl(name: string, fields: string[], category = "TRANSP"): File {
  return {filename: name.toLowerCase() + ".tabl.xml", contents: `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
<DD02V><TABNAME>${name}</TABNAME><TABCLASS>${category}</TABCLASS></DD02V>
<DD03P_TABLE>
${fields.map(f => `<DD03P>${f}</DD03P>`).join("\n")}
</DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`};
}

function struct(name: string, fields: string[]): File {
  return tabl(name, fields, "INTTAB");
}

const KEY = "<KEYFLAG>X</KEYFLAG>";

function char(name: string, key = ""): string {
  return `<FIELDNAME>${name}</FIELDNAME>${key}<DATATYPE>CHAR</DATATYPE><LENG>000001</LENG>`;
}

function client(key = ""): string {
  return `<FIELDNAME>MANDT</FIELDNAME>${key}<DATATYPE>CLNT</DATATYPE><LENG>000003</LENG>`;
}

function include(fieldname: string, structure: string, group = "", key = ""): string {
  const groupname = group === "" ? "" : `<GROUPNAME>${group}</GROUPNAME>`;
  return `<FIELDNAME>${fieldname}</FIELDNAME>${key}<PRECFIELD>${structure}</PRECFIELD>${groupname}<COMPTYPE>S</COMPTYPE>`;
}

const files = [
  struct("ZINNER", [char("A")]),
  struct("ZMID", [char("K"), include(".INCLUDE", "ZINNER", "G")]),
  struct("ZOUTER", [include(".INCLUDE", "ZMID", "H"), char("B")]),
  struct("ZSUFFIX", [char("K"), include(".INCLU-_S", "ZINNER", "G")]),
  struct("ZCLIENT", [include(".INCLUDE", "ZCLIENTIN", "C"), char("K")]),
  struct("ZCLIENTIN", [client()]),

  tabl("ZDIRECT", [include(".INCLUDE", "ZINNER", "G", KEY), char("D")]),
  tabl("ZTAB", [include(".INCLUDE", "ZMID", "", KEY), char("D")]),
  tabl("ZGROUPS", [include(".INCLUDE", "ZMID", "H", KEY), char("D")]),
  tabl("ZTWO", [client(KEY), include(".INCLUDE", "ZOUTER", "I", KEY), char("D")]),
  tabl("ZPLAIN", [include(".INCLU-_X", "ZINNER", "", KEY), char("D")]),
  tabl("ZOUTERSUF", [include(".INCLU-_X", "ZMID", "H", KEY), char("D")]),
  tabl("ZINNERSUF", [include(".INCLUDE", "ZSUFFIX", "H", KEY), char("D")]),
  tabl("ZBOTHSUF", [include(".INCLU-_X", "ZSUFFIX", "H", KEY), char("D")]),
  tabl("ZSEVERAL", [include(".INCLU-_1", "ZMID", "H1", KEY), char("L", KEY), include(".INCLU-_2", "ZMID", "H2", KEY), char("D")]),
  tabl("ZNOTKEY", [char("L", KEY), include(".INCLUDE", "ZMID", "H")]),
  tabl("ZCLIENTTAB", [include(".INCLUDE", "ZCLIENT", "", KEY), char("D")]),
  tabl("ZMISSING", [char("L", KEY), include(".INCLUDE", "ZNOTFOUND", "G", KEY), char("D")]),
  tabl("ZVOID", [char("L", KEY), include(".INCLUDE", "VOIDED", "G", KEY), char("D")]),
];

/** the message of the first issue */
function first(select: string): string | undefined {
  const contents = `TYPES: BEGIN OF ty, x TYPE c LENGTH 1, END OF ty.
DATA t TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
${select}`;
  return runMulti([...files, {filename: "zfoobar.prog.abap", contents}])[0]?.getMessage();
}

describe("syntax.ts, a group of an include is no key field of the database table", () => {
  const reg = new Registry().addFiles(files.map(f => new MemoryFile(f.filename, f.contents))).parse();

  const keys: [string, string[]][] = [
    ["ZDIRECT", ["A"]],
    ["ZTAB", ["K", "A"]],
    ["ZGROUPS", ["K", "A"]],
    ["ZTWO", ["MANDT", "K", "A", "B"]],
    ["ZPLAIN", ["A_X"]],
    ["ZOUTERSUF", ["K_X", "A_X"]],
    ["ZINNERSUF", ["K", "A_S"]],
    // the suffix of the inner include is first
    ["ZBOTHSUF", ["K_X", "A_S_X"]],
    ["ZSEVERAL", ["K_1", "A_1", "L", "K_2", "A_2"]],
    ["ZNOTKEY", ["L"]],
    ["ZCLIENTTAB", ["MANDT", "K"]],
    ["ZMISSING", ["L"]],
    ["ZVOID", ["L"]],
  ];
  for (const [name, expected] of keys) {
    it("keys of " + name, () => {
      expect((reg.getObject("TABL", name) as Table).listKeys(reg)).to.deep.equal(expected);
    });
  }

  it("the client field is found behind a group", () => {
    expect((reg.getObject("TABL", "ZCLIENTTAB") as Table).getClientField(reg)).to.equal("MANDT");
  });

  // the field list, the source, and the field for the condition
  const valid: [string, string, string][] = [
    ["a", "zdirect", "a"],
    ["k, a", "ztab", "k"],
    ["a, d, k", "ztab", "k"],
    ["*", "ztab", "k"],
    ["DISTINCT k, a", "ztab", "k"],
    ["k AS x, a AS y", "ztab", "k"],
    ["k AS a, a AS k", "ztab", "k"],
    ["ztab~k, ztab~a", "ztab", "k"],
    ["z~k, z~a", "ztab AS z", "z~k"],
    ["z~*", "ztab AS z", "z~k"],
    ["k, a", "zgroups", "k"],
    ["k, a, b", "ztwo", "k"],
    ["mandt, k, a, b", "ztwo", "k"],
    ["a_x", "zplain", "a_x"],
    ["k_x, a_x", "zoutersuf", "k_x"],
    ["k, a_s", "zinnersuf", "k"],
    ["k_x, a_s_x", "zbothsuf", "k_x"],
    ["k_1, a_1, l, k_2, a_2", "zseveral", "l"],
    ["l", "znotkey", "l"],
    ["k", "zclienttab", "k"],
  ];
  for (const [list, source, where] of valid) {
    it(`SELECT ${list} FROM ${source}`, () => {
      expect(first(`SELECT ${list} FROM ${source} FOR ALL ENTRIES IN @t WHERE ${where} = @t-x
  ORDER BY PRIMARY KEY INTO TABLE @DATA(r).`)).to.equal(undefined);
    });
  }

  const invalid: [string, string, string, string][] = [
    ["d", "zdirect", "a", "a"],
    ["k", "ztab", "k", "a"],
    ["d", "ztab", "k", "k, a"],
    ["k, d AS a", "ztab", "k", "a"],
    ["z~k", "ztab AS z", "z~k", "a"],
    ["k, a", "ztwo", "k", "b"],
    ["k_x", "zoutersuf", "k_x", "a_x"],
    ["k_x", "zbothsuf", "k_x", "a_s_x"],
    ["k_1, a_1, l, k_2", "zseveral", "l", "a_2"],
    ["k, a", "znotkey", "l", "l"],
    ["d", "zclienttab", "k", "k"],
  ];
  for (const [list, source, where, missing] of invalid) {
    it(`error, SELECT ${list} FROM ${source}`, () => {
      expect(first(`SELECT ${list} FROM ${source} FOR ALL ENTRIES IN @t WHERE ${where} = @t-x
  ORDER BY PRIMARY KEY INTO TABLE @DATA(r).`)).to.match(new RegExp(`the field list must contain the primary key, missing ${missing}$`));
    });
  }

  for (const source of ["zmissing", "zvoid"]) {
    it(`the include of the key cannot be resolved, ${source}`, () => {
      expect(first(`SELECT l FROM ${source} FOR ALL ENTRIES IN @t WHERE l = @t-x
  ORDER BY PRIMARY KEY INTO TABLE @DATA(r).`) ?? "").to.not.contain("the field list must contain the primary key");
    });
  }
});
