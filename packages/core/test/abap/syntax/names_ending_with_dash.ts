import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";

function run(code: string): string[] {
  const config = Config.getDefault(Version.v816).get();
  config.rules = {check_syntax: true, parser_error: true, parser_missing_space: true, unknown_types: true, structure: true};
  const reg = new Registry(new Config(JSON.stringify(config)))
    .addFile(new MemoryFile("zfoobar.prog.abap", "REPORT zfoobar.\n" + code)).parse();
  return reg.findIssues().map(i => i.getMessage());
}

const PARSER_ERROR = /^Statement does not exist/;

const DATA = `TYPES: BEGIN OF ty, c TYPE i, END OF ty.
DATA x TYPE i.
DATA str TYPE string.
DATA a- TYPE i.
DATA a--b TYPE i.
DATA a--- TYPE i.
DATA c- TYPE c LENGTH 10.
DATA c--b TYPE c LENGTH 10.
DATA: BEGIN OF s-, c TYPE i, e TYPE c LENGTH 5, END OF s-.
DATA: BEGIN OF r, d- TYPE i, d--e TYPE i, END OF r.
DATA: BEGIN OF g, c TYPE i, END OF g.
DATA t- TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA t--b TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA tr LIKE STANDARD TABLE OF r WITH DEFAULT KEY.
DATA o- TYPE REF TO object.
DATA p- TYPE REF TO ty.
CONSTANTS k- TYPE i VALUE 5.
FIELD-SYMBOLS <a--b> TYPE i.
FIELD-SYMBOLS <a-b-c> TYPE i.
FORM h TABLES i USING v CHANGING w.
ENDFORM.
`;

describe("syntax, names that end with a dash or have several dashes in a row", () => {

  const valid: {name: string, code: string}[] = [
    {name: "assignment", code: "a- = 1.\na--b = 1.\na--- = 1.\ns--c = 1.\na- += 1."},
    {name: "source", code: "x = a-.\nx = a--b.\nx = a---.\nx = s--c.\nx = k-."},
    {name: "calculation", code: "x = a- + 1.\nx = 1 + a-.\nx = a- - 1.\nx = a- - a--b.\nx = ( a- + 1 ) * a-.\nx = - a-."},
    {name: "component", code: "r-d- = 1.\nr-d--e = r-d-.\nCLEAR r-d-.\nx = tr[ 1 ]-d-.\ntr[ 1 ]-d--e = 1."},
    {name: "end of the statement", code: "CLEAR a-.\nWRITE a-.\nWRITE: a-, a--b.\nCLEAR: a-, a--b, s-, t-, o-."},
    {name: "substring", code: "c-(2) = c--b(2).\nWRITE c-(2).\nc--b+x(2) = 'ab'.\nx = c--b+a-(a-)."},
    {name: "table", code: "CLEAR t-[].\nCLEAR t--b[].\nx = t-[ 1 ].\nt-[ 1 ] = 1.\nx = t--b[ 1 ]-c.\nx = lines( t- )."},
    {name: "reference", code: "p-->c = 1.\nx = p-->c.\nCALL METHOD o-->('M') EXPORTING p = a-."},
    {name: "field symbol", code: "ASSIGN a- TO <a--b>.\n<a--b> = 1.\n<a-b-c> = <a--b>."},
    {name: "inline field symbol", code: "ASSIGN a- TO FIELD-SYMBOL(<y-z>).\n<y-z> = 1.\nASSIGN a- TO FIELD-SYMBOL(<y--z>).\n<y--z> = 1."},
    {name: "inline declaration", code: "DATA(y-) = 1.\ny- = 2.\nDATA(y--b) = y-.\ny--b = 2."},
    {name: "LIKE", code: "DATA y LIKE a-.\nDATA z LIKE s-.\nDATA w LIKE s--c.\nDATA v LIKE LINE OF t--b.\ny = z-c + v-c.\nw = 1."},
    {name: "VALUE and LENGTH", code: "DATA y TYPE i VALUE k-.\nDATA z TYPE c LENGTH k-.\nz+4(1) = 'A'."},
    {name: "string template", code: "str = |{ a- }{ a--b }|.\nstr = c- && c--b."},
    {name: "conditions", code: "IF a- = 1 OR a- > a--b OR a- IS INITIAL.\nENDIF.\nCASE a-.\n  WHEN a--b.\nENDCASE."},
    {name: "statements", code: "MOVE a- TO a--b.\nADD a- TO a-.\nAPPEND a- TO t-.\nSORT t-.\nMOVE-CORRESPONDING g TO s-.\n"
      + "DO a- TIMES.\nENDDO.\nCONCATENATE c- c--b INTO c-.\nREAD TABLE t- INTO a- INDEX a-."},
    {name: "EXPORT", code: "EXPORT a- a--b TO MEMORY ID 'A'.\nEXPORT a = a- TO MEMORY ID 'A'."},
    {name: "PERFORM", code: "PERFORM h TABLES t- USING a- CHANGING a--b."},
    {name: "host variables", code: "SELECT SINGLE mandt FROM t000 INTO @c- WHERE logsys = @c--b.\n"
      + "SELECT SINGLE mandt FROM t000 INTO c- WHERE logsys = c-.\nSELECT SINGLE @a- + 1 AS n FROM t000 INTO @x."},
    {name: "RANGES", code: "RANGES y- FOR a-.\ny--low = 1.\nAPPEND y-."},
    {name: "structured constant", code: "CONSTANTS: BEGIN OF y-, c TYPE i VALUE 3, END OF y-.\nDATA z TYPE i VALUE y--c.\nz = y--c."},
    {name: "constructor expressions", code: "DATA(y) = VALUE ty( c = a- ).\ny-c = COND i( WHEN a- = 1 THEN a- ELSE a--b )."},
    {name: "the name without the dash is another variable", code: "DATA a TYPE i.\na- = a.\na = a- - a--b.\nCLEAR a-."},
  ];
  for (const {name, code} of valid) {
    it(name, () => {
      expect(run(DATA + "FORM foo.\n" + code + "\nENDFORM.")).to.deep.equal([]);
    });
  }

  it("FORM parameters", () => {
    expect(run(DATA + `FORM foo USING p- TYPE i q--b TYPE i u- v- STRUCTURE s-.
  x = p- + q--b + v--c.
  CLEAR u-.
ENDFORM.`)).to.deep.equal([]);
  });

  it("a variable of the program in a method", () => {
    expect(run(DATA + `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    a- = 1.
    s--c = a--b.
  ENDMETHOD.
ENDCLASS.`)).to.deep.equal([]);
  });

  const invalid: {name: string, code: string, expected: RegExp | string}[] = [
    {name: "unknown target", code: "zz- = 1.", expected: `"zz" not found, Target`},
    {name: "unknown target, two dashes", code: "zz--b = 1.", expected: `"zz" not found, Target`},
    {name: "unfinished target", code: "CLEAR g-.", expected: "Ending with dash"},
    {name: "unfinished source", code: "x = g-.", expected: "Ending with dash"},
    {name: "unfinished component", code: "WRITE g-c-.", expected: "Ending with dash"},
    {name: "target, two dashes, the structure has one in the name", code: "g--c = 1.", expected: "Ending with dash"},
    {name: "two dashes, but the variables have one and three", code: "a-- = 1.", expected: "Ending with dash"},
    {name: "an elementary variable, unfinished", code: "x- = 1.", expected: "Ending with dash"},
    {name: "unknown component", code: "s--nope = 1.", expected: `Component "nope" not found in structure`},
    {name: "constant", code: "k- = 1.", expected: `"k-" cannot be modified, it is readonly`},
    {name: "no operator", code: "x = a- 1.", expected: PARSER_ERROR},
    {name: "no blanks", code: "x = a -1.", expected: PARSER_ERROR},
    {name: "no blank in front of -=", code: "a-= 1.", expected: PARSER_ERROR},
  ];
  for (const {name, code, expected} of invalid) {
    it("error, " + name, () => {
      const messages = run(DATA + "FORM foo.\n" + code + "\nENDFORM.");
      expect(messages.length).to.equal(1);
      expect(messages[0]).to.match(typeof expected === "string" ? new RegExp("^" + expected + "$") : expected);
    });
  }

});
