import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";

const table = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <DD02V><TABNAME>ZTAB</TABNAME><TABCLASS>TRANSP</TABCLASS><DDTEXT>t</DDTEXT><CONTFLAG>A</CONTFLAG></DD02V>
  <DD03P_TABLE>
   <DD03P><FIELDNAME>F</FIELDNAME><KEYFLAG>X</KEYFLAG><INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN>
    <DATATYPE>CHAR</DATATYPE><LENG>000010</LENG></DD03P>
   <DD03P><FIELDNAME>N</FIELDNAME><INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG></DD03P>
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

function run(abap: string): string[] {
  const config = {...Config.getDefault().get(), rules: {parser_error: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile("zfoo.prog.abap", "REPORT zfoo.\nDATA int TYPE i.\nDATA ref TYPE REF TO data.\n" + abap));
  reg.addFile(new MemoryFile("ztab.tabl.xml", table));
  return reg.parse().findIssues().filter(i => i.getFilename() === "zfoo.prog.abap").map(i => i.getMessage());
}

describe("check_syntax, ABAP SQL, alias names with digits only", () => {

  const sources: {[name: string]: string} = {
    "columns": "SELECT n AS 1, f AS 2 FROM ztab INTO TABLE @DATA(tab).",
    "without a blank behind the comma": "SELECT n AS 1,( f ) AS 2 FROM ztab INTO TABLE @DATA(tab).",
    "expressions": "SELECT n + 5 AS 1, MAX( f ) AS 2 FROM ztab GROUP BY n INTO TABLE @DATA(tab).",
    "data source": "SELECT 1~n AS 1, 2~f AS 2 FROM ztab AS 1 INNER JOIN ztab AS 2 ON 1~n = 2~n INTO TABLE @DATA(tab).",
    "UNION": "SELECT n AS 1, f AS 2 FROM ztab UNION SELECT n AS 1, f AS 2 FROM ztab ORDER BY 1 INTO TABLE @DATA(tab).",
  };
  for (const name in sources) {
    it(`components of the inline declared table, ${name}`, () => {
      expect(run(sources[name] + `
LOOP AT tab INTO DATA(row) WHERE 1 = 5.
  WRITE row-1.
  WRITE row-2.
ENDLOOP.
int = tab[ 1 = 5 ]-1.
SORT tab BY 1 2 DESCENDING.`)).to.deep.equal([]);
      expect(run(sources[name] + "\nref = tab[ 1 ]-1.")).to.deep.equal(["Incompatible types"]);
      expect(run(sources[name] + "\nref = tab[ 1 ]-2.")).to.deep.equal(["Incompatible types"]);
      expect(run(sources[name] + "\nint = tab[ 1 ]-3.")).to.deep.equal([`Component "3" not found in structure`]);
    });
  }

  it("inline declared work area", () => {
    expect(run("SELECT SINGLE n AS 1, f AS 2 FROM ztab INTO @DATA(row).\nWRITE row-1.")).to.deep.equal([]);
    expect(run("SELECT SINGLE n AS 1, f AS 2 FROM ztab INTO @DATA(row).\nWRITE row-3."))
      .to.deep.equal([`Component "3" not found in structure`]);
  });

  it("the alias with a dash is one name, and not a calculation", () => {
    expect(run(`
TYPES: BEGIN OF ty, n TYPE i, END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
SELECT n AS a-1, n FROM ztab INTO CORRESPONDING FIELDS OF TABLE @tab.
SELECT n AS a-1 n FROM ztab INTO CORRESPONDING FIELDS OF TABLE tab.`)).to.deep.equal([]);
  });

});
