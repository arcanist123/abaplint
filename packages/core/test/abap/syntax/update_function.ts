import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {UpdateDatabase} from "../../../src/abap/2_statements/statements";
import {UnusedVariables} from "../../../src/rules/unused_variables";
import {runMulti} from "./syntax";

const ztab = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>C</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
    <DD03P>
     <FIELDNAME>N</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>X</INTTYPE>
     <INTLEN>000004</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>INT4</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
    <DD03P>
     <FIELDNAME>M</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>X</INTTYPE>
     <INTLEN>000004</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>INT4</DATATYPE>
     <LENG>000010</LENG>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

const declarations = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING i TYPE i RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    r = i.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA: BEGIN OF s, a TYPE i, END OF s.
DATA t LIKE STANDARD TABLE OF s WITH EMPTY KEY.
DATA dyn TYPE string.
DATA lines TYPE STANDARD TABLE OF string WITH EMPTY KEY.
`;

function files(statement: string) {
  return [
    {filename: "ztab.tabl.xml", contents: ztab},
    {filename: "zfoobar.prog.abap", contents: declarations + statement},
  ];
}

function run(statement: string): string[] {
  const reg = new Registry().addFiles(files(statement).map(f => new MemoryFile(f.filename, f.contents))).parse();
  const statements = (reg.getObject("PROG", "ZFOOBAR") as ABAPObject).getABAPFiles()[0].getStatements();
  expect(statements[statements.length - 1].get()).to.be.instanceof(UpdateDatabase);
  return runMulti(files(statement)).map(i => i.getMessage());
}

describe("syntax, UPDATE SET with SQL functions, dynamic parts, a minus and a plus", () => {

  const ok = [
    "UPDATE ztab SET n = abs( n ).",
    "UPDATE ztab SET n = n + abs( m ) WHERE c = 'a'.",
    "UPDATE ztab SET n = coalesce( n, m, 1 ).",
    "UPDATE ztab SET n = coalesce( n, NULL ).",
    "UPDATE ztab SET n = abs( ztab~n ).",
    "UPDATE ztab SET n = abs( CASE WHEN m = 1 THEN n ELSE 2 END ).",
    "UPDATE ztab SET c = upper( c ), n = 1.",
    "UPDATE ztab SET n = 1, c = upper( c ), m = @i.",
    "UPDATE ztab SET c = CAST( 'a' AS CHAR( 10 ) ).",
    "UPDATE ztab SET n = abs( @i ).",
    "UPDATE ztab SET n = coalesce( @s-a, @( t[ 1 ]-a ) ).",
    "UPDATE ztab SET n = n - abs( @( lcl=>m( i + 1 ) ) ).",
    "UPDATE ztab SET n = abs( n ) WHERE abs( n ) = abs( m ).",
    "UPDATE ztab SET: n = abs( n ), m = abs( m ).",
    "UPDATE ztab SET: n = abs( n ) WHERE c = 'a', m = 5 WHERE c = 'b'.",
    "UPDATE (s) SET nope = abs( nope ).",
    "UPDATE ztab SET n = 1 m = 2.",
    "UPDATE ztab SET n = n + 1 m = i.",
    "UPDATE ztab SET n = 1, (dyn).",
    "UPDATE ztab SET (dyn), n = 1 WHERE c = 'a'.",
    "UPDATE ztab SET (dyn), (lines).",
    "UPDATE ztab SET n = 1 (dyn).",
    "UPDATE ztab SET (dyn) n = 1.",
    "UPDATE ztab SET (dyn) (lines) WHERE (lines).",
    "UPDATE ztab SET n = 1, (dyn), m = 2.",
    "UPDATE ztab SET n = i (dyn) m = i.",
    "UPDATE ztab SET n = abs( n ), (dyn).",
    "UPDATE ztab SET (dyn), n = abs( n ).",
    "UPDATE ztab SET: n = 1, (dyn).",
    "UPDATE (dyn) SET nope = 1, (dyn).",
    "UPDATE ztab SET ('N = 1'), (dyn).",
    "UPDATE ztab SET n = n -i.",
    "UPDATE ztab SET n = n -s-a.",
    "UPDATE ztab SET n = n -sy-index.",
    "UPDATE ztab SET n = n -'5'.",
    "UPDATE ztab SET n = n -ztab~m.",
    "UPDATE ztab SET n = ztab~n -i.",
    "UPDATE ztab SET n = n -i m = m -i WHERE c = 'a'.",
    "UPDATE ztab SET: n = n -i, m = m -i WHERE c = 'a'.",
    "UPDATE ztab SET n = n -i (dyn).",
    "UPDATE (dyn) SET nope = nope -i.",
    "UPDATE ztab SET n = n +'5'.",
    "UPDATE ztab SET n = n +`5`.",
    "UPDATE ztab SET n = ztab~n +'5'.",
    "UPDATE ztab SET n = n +'5' m = m +'1' WHERE c = 'a'.",
    "UPDATE ztab SET: n = n +'5', m = m +'1' WHERE c = 'a'.",
    "UPDATE ztab SET n = n +'5', (dyn).",
    "UPDATE (dyn) SET nope = nope +'5'.",
  ];
  for (const abap of ok) {
    it("ok, " + abap, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  const error: [string, string][] = [
    ["UPDATE ztab SET n = abs( @nope ).", "nope"],
    ["UPDATE ztab SET n = abs( @( nope ) ).", "nope"],
    ["UPDATE ztab SET n = n + abs( @nope ).", "nope"],
    ["UPDATE ztab SET n = abs( @s-nope ).", "nope"],
    ["UPDATE ztab SET nope = abs( n ).", "nope"],
    ["UPDATE ztab SET n = abs( nope ).", "nope"],
    ["UPDATE ztab SET n = n + coalesce( 1, abs( nope ) ).", "nope"],
    ["UPDATE ztab SET n = abs( i ).", "field i"],
    ["UPDATE ztab SET n = abs( n ) m = 5.", "separated by commas"],
    ["UPDATE ztab SET m = m + 5 n = abs( n ).", "separated by commas"],
    ["UPDATE ztab SET m = 5 n = n + abs( n ).", "separated by commas"],
    ["UPDATE ztab SET n = abs( n ) (dyn).", "separated by commas"],
    ["UPDATE ztab SET (dyn) n = abs( n ).", "separated by commas"],
    ["UPDATE ztab SET n = 1, (dyn) m = 2.", "separated by commas"],
    ["UPDATE ztab SET n = 1 (dyn), m = 2.", "separated by commas"],
    ["UPDATE ztab SET (dyn), (dyn) (dyn).", "separated by commas"],
    ["UPDATE ztab SET n = 1, (nope).", "nope"],
    ["UPDATE ztab SET (nope), n = 1.", "nope"],
    ["UPDATE ztab SET (dyn) (nope).", "nope"],
    ["UPDATE ztab SET (dyn), (s-nope).", "nope"],
    ["UPDATE ztab SET nope = 1, (dyn).", "nope"],
    ["UPDATE ztab SET (dyn) nope = 1.", "nope"],
    ["UPDATE ztab SET (dyn), n = 1 WHERE nope = 1.", "nope"],
    ["UPDATE ztab SET n = n -nope.", "nope"],
    ["UPDATE ztab SET n = n -s-nope.", "nope"],
    ["UPDATE ztab SET n = n -nope m = 1.", "nope"],
    ["UPDATE ztab SET n = nope -i.", "nope"],
    ["UPDATE ztab SET nope = nope -i.", "nope"],
    ["UPDATE ztab SET n = nope +'5'.", "nope"],
    ["UPDATE ztab SET n = n +'5' nope = 1.", "nope"],
  ];
  for (const [abap, expected] of error) {
    it("error, " + abap, () => {
      const messages = run(abap);
      expect(messages.length).to.equal(1);
      expect(messages[0].toLowerCase()).to.contain(expected);
    });
  }

  it("host variables in functions are used", () => {
    const abap = `FORM foo.
  DATA lv_one TYPE i.
  DATA lv_two TYPE i.
  DATA lv_three TYPE i.
  UPDATE ztab SET n = abs( @lv_one ), m = m + coalesce( m, @( lv_two + 1 ) ).
ENDFORM.`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("ztab.tabl.xml", ztab));
    reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
    reg.parse();
    const messages = new UnusedVariables().initialize(reg).run(reg.getObject("PROG", "ZFOOBAR")!).map(i => i.getMessage());
    expect(messages.length).to.equal(1);
    expect(messages[0]).to.contain("lv_three");
  });

  it("a host variable directly behind a minus is used", () => {
    const abap = `FORM foo.
  DATA lv_one TYPE i.
  DATA lv_three TYPE i.
  UPDATE ztab SET n = n -lv_one.
ENDFORM.`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("ztab.tabl.xml", ztab));
    reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
    reg.parse();
    const messages = new UnusedVariables().initialize(reg).run(reg.getObject("PROG", "ZFOOBAR")!).map(i => i.getMessage());
    expect(messages.length).to.equal(1);
    expect(messages[0]).to.contain("lv_three");
  });

  it("the variables of all dynamic parts are used", () => {
    const abap = `FORM foo.
  DATA lv_one TYPE string.
  DATA lv_two TYPE string.
  DATA lv_three TYPE string.
  UPDATE ztab SET (lv_one), n = 1, (lv_two).
ENDFORM.`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("ztab.tabl.xml", ztab));
    reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
    reg.parse();
    const messages = new UnusedVariables().initialize(reg).run(reg.getObject("PROG", "ZFOOBAR")!).map(i => i.getMessage());
    expect(messages.length).to.equal(1);
    expect(messages[0]).to.contain("lv_three");
  });

});
