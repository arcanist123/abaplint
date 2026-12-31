import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ReleaseName} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import {PackedType, StructureType, TableType, VoidType} from "../../../src/abap/types/basic";

function field(name: string, attributes: string): string {
  return `<DD03P><FIELDNAME>${name}</FIELDNAME>${attributes}</DD03P>`;
}

const table = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <DD02V><TABNAME>ZORDERS</TABNAME><DDLANGUAGE>E</DDLANGUAGE>
   <TABCLASS>TRANSP</TABCLASS><DDTEXT>Orders</DDTEXT><CONTFLAG>A</CONTFLAG></DD02V>
  <DD03P_TABLE>
   ${field("ID", "<KEYFLAG>X</KEYFLAG><INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><NOTNULL>X</NOTNULL><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>")}
   ${field("QTY", "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>")}
   ${field("BIG", "<INTTYPE>8</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>INT8</DATATYPE><LENG>000019</LENG>")}
   ${field("AMOUNT", "<INTTYPE>P</INTTYPE><INTLEN>000006</INTLEN><DATATYPE>DEC</DATATYPE><LENG>000011</LENG><DECIMALS>000002</DECIMALS>")}
   ${field("RATIO", "<INTTYPE>F</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>FLTP</DATATYPE><LENG>000016</LENG>")}
   ${field("TINY", "<INTTYPE>X</INTTYPE><INTLEN>000001</INTLEN><DATATYPE>INT1</DATATYPE><LENG>000003</LENG>")}
   ${field("SMALL", "<INTTYPE>X</INTTYPE><INTLEN>000002</INTLEN><DATATYPE>INT2</DATATYPE><LENG>000005</LENG>")}
   ${field("SHORT", "<INTTYPE>a</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>D16N</DATATYPE><LENG>000016</LENG>")}
   ${field("CODE", "<INTTYPE>N</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>NUMC</DATATYPE><LENG>000004</LENG>")}
   ${field("DAY", "<INTTYPE>D</INTTYPE><INTLEN>000016</INTLEN><DATATYPE>DATS</DATATYPE><LENG>000008</LENG>")}
   ${field("TEXT", "<INTTYPE>g</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>SSTR</DATATYPE><LENG>000256</LENG>")}
   ${field("PRECISE", "<INTTYPE>e</INTTYPE><INTLEN>000016</INTLEN><DATATYPE>D34N</DATATYPE><LENG>000034</LENG>")}
   ${field("HASH", "<INTTYPE>X</INTTYPE><INTLEN>000010</INTLEN><DATATYPE>RAW</DATATYPE><LENG>000010</LENG>")}
   ${field("NOTE", "<INTTYPE>g</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>STRG</DATATYPE>")}
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

// a packed column with an even number of digits
const amounts = table.replace(/ZORDERS/g, "ZAMOUNTS").replace("<LENG>000011</LENG><DECIMALS>", "<LENG>000010</LENG><DECIMALS>");

// two columns, "id" is also a column of the other tables
const small = table.replace(/ZORDERS/g, "ZSMALL").replace(/ +<DD03P><FIELDNAME>(?!ID<|QTY<).*\n/g, "").replace("<FIELDNAME>QTY<", "<FIELDNAME>TOTAL<");

const filename = "zfoobar.prog.abap";

function buildRegistry(source: string, version: ReleaseName): Registry {
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version}, rules: {parser_error: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile(filename, source));
  reg.addFile(new MemoryFile("zamounts.tabl.xml", amounts));
  reg.addFile(new MemoryFile("zsmall.tabl.xml", small));
  reg.addFile(new MemoryFile("zorders.tabl.xml", table)).parse();
  return reg;
}

function messages(source: string): string[] {
  return buildRegistry(source, "Newest").findIssues().map(i => i.getMessage());
}

/** returns the type of the variable "v", after checking that the program has no syntax errors */
function findType(select: string, version: ReleaseName): AbstractType | undefined {
  const reg = buildRegistry(select, version);
  expect(reg.findIssues().map(i => i.getMessage())).to.deep.equal([]);
  const obj = reg.getObject("PROG", "ZFOOBAR") as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable("v")?.getType();
}

function typeOf(select: string, version: ReleaseName = "Newest"): string | undefined {
  return findType(select, version)?.toABAP();
}

/** returns the names and types of the columns of the structure or internal table "v" */
function columnsOf(select: string): string[] | undefined {
  const type = findType(select, "Newest");
  const row = type instanceof TableType ? type.getRowType() : type;
  return row instanceof StructureType
    ? row.getComponents().map(c => `${c.name.toLowerCase()} TYPE ${c.type.toABAP()}`) : undefined;
}

describe("syntax, SELECT, types of inline declarations", () => {

  const elementary: {column: string, type: string}[] = [
    {column: "MAX( id )", type: "c LENGTH 10"},
    {column: "MAX( qty )", type: "i"},
    {column: "MIN( amount )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "SUM( qty )", type: "i"},
    {column: "SUM( DISTINCT amount )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "SUM( ratio )", type: "f"},
    {column: "SUM( qty ) AS total", type: "i"},
    {column: "MAX( o~qty )", type: "i"},
    {column: "MAX( upper( id ) )", type: "c LENGTH 10"},
    {column: "AVG( qty )", type: "f"},
    {column: "AVG( DISTINCT amount )", type: "f"},
    {column: "AVG( precise )", type: "decfloat34"},
    {column: "AVG( qty AS DEC( 16,4 ) )", type: "p LENGTH 9 DECIMALS 4"},
    {column: "AVG( big AS D16N )", type: "decfloat16"},
    {column: "AVG( qty AS D34N )", type: "decfloat34"},
    {column: "AVG( ratio AS FLTP )", type: "f"},
    {column: "COUNT( DISTINCT id )", type: "int8"},
    {column: "COUNT( * )", type: "int8"},
    {column: "o~id", type: "c LENGTH 10"},
    {column: "o~amount", type: "p LENGTH 6 DECIMALS 2"},
  ];

  for (const {column, type} of elementary) {
    it(`${column}, work area`, () => {
      expect(typeOf(`SELECT SINGLE FROM zorders AS o FIELDS ${column} WHERE id <> '' INTO @DATA(v).`)).to.equal(type);
    });

    it(`${column}, list of targets`, () => {
      expect(typeOf(`SELECT SINGLE FROM zorders AS o FIELDS ${column} WHERE id <> '' INTO (@DATA(v)).`)).to.equal(type);
    });
  }

  it("classic order of the clauses", () => {
    expect(typeOf(`SELECT SUM( qty ) FROM zorders INTO @DATA(v).`)).to.equal("i");
    expect(typeOf(`SELECT SUM( qty ) FROM zorders INTO @DATA(v).`, "v740sp05")).to.equal("i");
  });

  it("the columns of a structure", () => {
    const select = `SELECT SINGLE FROM zorders AS o FIELDS o~id, MAX( qty ) AS top, AVG( qty ) AS mean GROUP BY id INTO @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "top TYPE i", "mean TYPE f"]);
  });

  it("the columns of an internal table", () => {
    const select = `SELECT FROM zorders AS o FIELDS o~id, o~qty AS quantity INTO TABLE @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "quantity TYPE i"]);
  });

  it("the columns of an internal table, one column", () => {
    expect(columnsOf(`SELECT FROM zorders AS o FIELDS o~qty INTO TABLE @DATA(v).`)).to.deep.equal(["qty TYPE i"]);
  });

  it("the columns of an internal table, aggregated", () => {
    const select = `SELECT FROM zorders AS o FIELDS o~id, SUM( o~amount ) AS total GROUP BY o~id INTO TABLE @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "total TYPE p LENGTH 6 DECIMALS 2"]);
  });

  it("the columns of an internal table, aggregated from a join", () => {
    const select = `SELECT FROM zorders AS o INNER JOIN zorders AS p ON p~id = o~id
      FIELDS o~id, MAX( p~qty ) AS top GROUP BY o~id INTO TABLE @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "top TYPE i"]);
  });

  // the type is undefined for a column that stays void
  const expressions: {column: string, type: string | undefined}[] = [
    // calculations
    {column: "qty + 1", type: "i"},
    {column: "qty * 2", type: "i"},
    {column: "- qty", type: "i"},
    {column: "( qty )", type: "i"},
    {column: "( qty + 1 ) * qty", type: "i"},
    {column: "tiny + tiny", type: "i"},
    {column: "qty + big", type: "int8"},
    {column: "ratio + 1", type: "f"},
    {column: "short + 1", type: "decfloat16"},
    {column: "short + ratio", type: "decfloat16"},
    {column: "precise * amount", type: "decfloat34"},
    {column: "- amount", type: "p LENGTH 6 DECIMALS 2"},
    {column: "amount + 1", type: "p LENGTH 7 DECIMALS 2"},
    {column: "amount * 2", type: "p LENGTH 12 DECIMALS 2"},
    {column: "amount - amount", type: "p LENGTH 7 DECIMALS 2"},
    {column: "amount * amount", type: "p LENGTH 12 DECIMALS 4"},
    {column: "amount + big", type: "p LENGTH 12 DECIMALS 2"},
    {column: "CAST( id AS DEC( 10,2 ) ) + tiny", type: "p LENGTH 6 DECIMALS 2"},
    {column: "CAST( id AS DEC( 10,2 ) ) + qty", type: "p LENGTH 7 DECIMALS 2"},
    {column: "CAST( id AS DEC( 10,2 ) ) * tiny", type: "p LENGTH 8 DECIMALS 2"},
    {column: "CAST( id AS DEC( 10,2 ) ) * qty * qty", type: undefined},
    {column: "qty + 5000000000", type: "p LENGTH 9 DECIMALS 0"},
    {column: "qty + CAST( id AS DEC( 10 ) ) * tiny", type: "p LENGTH 8 DECIMALS 0"},
    {column: "( qty + CAST( id AS DEC( 10 ) ) ) * tiny", type: "p LENGTH 8 DECIMALS 0"},
    {column: "qty + qty + CAST( id AS DEC( 10 ) )", type: "p LENGTH 7 DECIMALS 0"},
    {column: "CAST( id AS DEC( 10 ) ) + tiny * tiny", type: "p LENGTH 6 DECIMALS 0"},
    {column: "SUM( amount ) + 1", type: "p LENGTH 7 DECIMALS 2"},
    {column: "@sy-tabix + CAST( id AS DEC( 10 ) )", type: "p LENGTH 6 DECIMALS 0"},
    {column: "CAST( id AS DEC( 31 ) ) + 1", type: "p LENGTH 16 DECIMALS 0"},
    {column: "CAST( id AS DEC( 31,2 ) ) + 1", type: undefined},
    {column: "amount + ratio", type: undefined},
    {column: "amount + id", type: undefined},
    {column: "SUM( qty ) + 1", type: "i"},
    {column: "SUM( qty + 1 )", type: "i"},
    {column: "COUNT( * ) + 1", type: "int8"},
    // literals
    {column: "'abc'", type: "c LENGTH 3"},
    {column: "'ab '", type: "c LENGTH 3"},
    {column: "'it''s'", type: "c LENGTH 4"},
    {column: "`abc`", type: "string"},
    {column: "5", type: "i"},
    {column: "-5", type: "i"},
    {column: "( 5 )", type: "i"},
    {column: "5000000000", type: "p LENGTH 8 DECIMALS 0"},
    {column: "CHAR`ab`", type: "c LENGTH 2"},
    {column: "INT8`5`", type: "int8"},
    {column: "RAW`AB12`", type: "x LENGTH 2"},
    {column: "DEC`5.25`", type: "p LENGTH 2 DECIMALS 2"},
    {column: "DEC`-0.25`", type: "p LENGTH 2 DECIMALS 2"},
    {column: "CURR`12.30`", type: "p LENGTH 3 DECIMALS 2"},
    {column: "QUAN`7`", type: "p LENGTH 1 DECIMALS 0"},
    {column: "UNIT`K`", type: "c LENGTH 2"},
    {column: "UNIT`KG`", type: "c LENGTH 2"},
    {column: "UNIT`KGM`", type: "c LENGTH 3"},
    // typed literals as operands
    {column: "upper( CHAR`a` )", type: "c LENGTH 1"},
    {column: "upper( CUKY`EUR` )", type: "c LENGTH 5"},
    {column: "upper( SSTRING`a` )", type: "string"},
    {column: "upper( CHAR`` )", type: "c LENGTH 1"},
    {column: "coalesce( id, CHAR`a` )", type: "c LENGTH 10"},
    {column: "coalesce( NULL, CHAR`a` )", type: "c LENGTH 1"},
    {column: "coalesce( INT4`1`, INT8`2` )", type: "int8"},
    {column: "concat( CHAR`ab`, id )", type: "c LENGTH 12"},
    {column: "concat( id, SSTRING`b` )", type: "string"},
    {column: "concat_with_space( CHAR`a`, CHAR`b`, INT4`2` )", type: "c LENGTH 4"},
    {column: "substring( CHAR`abc`, 1, 2 )", type: "c LENGTH 2"},
    {column: "substring( id, INT4`1`, INT8`2` )", type: "c LENGTH 2"},
    {column: "left( id, INT1`2` )", type: "c LENGTH 2"},
    {column: "lpad( CHAR`a`, 5, CHAR`x` )", type: "c LENGTH 5"},
    {column: "hextobin( CHAR`FF00` )", type: "x LENGTH 2"},
    {column: "bintohex( RAW`FF00` )", type: "c LENGTH 4"},
    {column: "replace( id, CHAR`ab`, CHAR`bcd` )", type: "c LENGTH 15"},
    {column: "replace( id, CHAR`ab  `, 'bcd' )", type: "c LENGTH 15"},
    {column: "replace( id, 'a', CHAR`bcd  ` )", type: "c LENGTH 30"},
    {column: "replace( CHAR`abc  `, 'a', 'bcd' )", type: "c LENGTH 9"},
    {column: "replace( CUKY`EUR`, 'E', 'bcd' )", type: "c LENGTH 9"},
    {column: "replace( id, SSTRING`ab`, 'bcd' )", type: "c LENGTH 15"},
    {column: "replace( id, 'a', CHAR`` )", type: "c LENGTH 10"},
    {column: "replace( id, CHAR``, 'bcd' )", type: "c LENGTH 10"},
    {column: "replace( id, 'a', SSTRING`` )", type: "string"},
    {column: "abs( INT1`5` )", type: "i"},
    {column: "abs( DEC`-5.25` )", type: "p LENGTH 2 DECIMALS 2"},
    {column: "round( DEC`5.255`, 2 )", type: "p LENGTH 3 DECIMALS 3"},
    {column: "ceil( DEC`5.25` )", type: "p LENGTH 2 DECIMALS 0"},
    {column: "div( INT4`5`, INT4`2` )", type: "i"},
    {column: "division( INT4`5`, INT4`2`, 2 )", type: "p LENGTH 7 DECIMALS 2"},
    {column: "division( DEC`5.25`, 2, INT4`2` )", type: "p LENGTH 2 DECIMALS 2"},
    {column: "CAST( UNIT`KG` AS UNIT )", type: "c LENGTH 2"},
    {column: "CAST( INT4`5` AS CHAR )", type: "c LENGTH 11"},
    {column: "CAST( DEC`5.25` AS CHAR )", type: "c LENGTH 5"},
    {column: "CAST( id AS CHAR( INT4`5` ) )", type: "c LENGTH 5"},
    {column: "CAST( id AS DEC( INT4`10`,INT4`2` ) )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "MAX( INT4`5` )", type: "i"},
    {column: "MIN( DEC`5.25` )", type: "p LENGTH 2 DECIMALS 2"},
    {column: "SUM( INT8`5` )", type: "int8"},
    {column: "AVG( INT4`5` )", type: "f"},
    {column: "AVG( INT4`5` AS DEC( INT4`10`, 2 ) )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "COUNT( DISTINCT CHAR`a` )", type: "int8"},
    {column: "STRING_AGG( CHAR`a`, CHAR`,` )", type: "string"},
    {column: "LEAD( CHAR`ab`, INT4`1`, 'abc' ) OVER( ORDER BY id )", type: "c LENGTH 3"},
    {column: "CASE WHEN qty = 1 THEN CHAR`a` ELSE CHAR`bcd` END", type: "c LENGTH 3"},
    {column: "CASE WHEN qty = 1 THEN ( CHAR`a` ) END", type: "c LENGTH 1"},
    {column: "CASE WHEN qty = 1 THEN CHAR`a` && id ELSE 'a' END", type: "c LENGTH 11"},
    {column: "CASE WHEN qty = 1 THEN - INT4`1` END", type: "i"},
    {column: "CASE qty WHEN INT4`1` THEN INT1`1` WHEN INT4`2` THEN INT2`3` END", type: "i"},
    {column: "CASE id WHEN CHAR`a` THEN 1 ELSE INT8`3` END", type: "int8"},
    {column: "CHAR``", type: "c LENGTH 1"},
    {column: "CLNT``", type: "c LENGTH 3"},
    {column: "CUKY``", type: "c LENGTH 5"},
    {column: "LANG``", type: "c LENGTH 1"},
    {column: "UNIT``", type: "c LENGTH 2"},
    {column: "SSTRING``", type: "string"},
    {column: "RAWSTRING``", type: "xstring"},
    {column: "UTCLONG``", type: "utclong"},
    {column: "NUMC``", type: undefined},
    // host variables
    {column: "@sy-uname", type: "c LENGTH 12"},
    {column: "@( sy-uname )", type: "c LENGTH 12"},
    {column: "@sy-tabix + 1", type: "i"},
    {column: "@sy-datum", type: "d"},
    {column: "@sy-uname && 'x'", type: "c LENGTH 13"},
    // operator &&
    {column: "id && 'x'", type: "c LENGTH 11"},
    {column: "( 'x' && id ) && 'yz'", type: "c LENGTH 13"},
    // CASE
    {column: "CASE WHEN qty = 1 THEN 'a' ELSE 'bb' END", type: "c LENGTH 2"},
    {column: "CASE qty WHEN 1 THEN 'a' WHEN 2 THEN 'bbb' END", type: "c LENGTH 3"},
    {column: "CASE WHEN qty = 1 THEN id ELSE 'x' END", type: "c LENGTH 10"},
    {column: "CASE WHEN qty = 1 THEN @sy-uname ELSE 'x' END", type: "c LENGTH 12"},
    {column: "CASE WHEN qty = 1 THEN qty + 1 ELSE - 5 END", type: "i"},
    {column: "CASE WHEN 1 + qty > 2 THEN qty ELSE 5 END", type: "i"},
    {column: "CASE WHEN qty = 1 THEN qty ELSE big END", type: "int8"},
    {column: "CASE WHEN qty = 1 THEN NULL ELSE 1 END", type: "i"},
    {column: "CASE WHEN qty = 1 THEN code ELSE code END", type: "n LENGTH 4"},
    {column: "CASE WHEN qty = 1 THEN code ELSE '1' END", type: "c LENGTH 4"},
    {column: "CASE WHEN qty = 1 THEN day ELSE day END", type: "d"},
    {column: "CASE WHEN qty = 1 THEN id ELSE text END", type: "string"},
    {column: "CASE WHEN qty = 1 THEN amount ELSE amount END", type: "p LENGTH 6 DECIMALS 2"},
    {column: "CASE WHEN qty = 1 THEN amount ELSE 1 END", type: "p LENGTH 7 DECIMALS 2"},
    {column: "CASE WHEN qty = 1 THEN amount ELSE tiny END", type: "p LENGTH 6 DECIMALS 2"},
    {column: "CASE WHEN qty = 1 THEN amount ELSE ratio END", type: undefined},
    {column: "CASE WHEN qty = 1 THEN CASE WHEN qty = 2 THEN 'abcd' END ELSE 'b' END", type: "c LENGTH 4"},
    // functions
    {column: "abs( qty )", type: "i"},
    {column: "abs( amount )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "div( big, 2 )", type: "int8"},
    {column: "mod( qty, 2 )", type: "i"},
    {column: "coalesce( qty, 0 )", type: "i"},
    {column: "coalesce( id, 'x' )", type: "c LENGTH 10"},
    {column: "coalesce( day, '20200101' )", type: "c LENGTH 8"},
    {column: "coalesce( amount, 0 )", type: "p LENGTH 7 DECIMALS 2"},
    {column: "coalesce( CAST( id AS DEC( 10,2 ) ), big )", type: "p LENGTH 11 DECIMALS 2"},
    {column: "coalesce( amount, short )", type: "decfloat16"},
    {column: "abs( amount + 1 )", type: "p LENGTH 7 DECIMALS 2"},
    {column: "div( CAST( id AS DEC( 10 ) ), 2 )", type: "p LENGTH 6 DECIMALS 0"},
    {column: "mod( CAST( id AS DEC( 10 ) ), tiny )", type: "p LENGTH 2 DECIMALS 0"},
    {column: "div( amount, 2 )", type: undefined},
    {column: "round( amount, 1 )", type: "p LENGTH 7 DECIMALS 2"},
    {column: "round( CAST( id AS DEC( 10,2 ) ), -1 )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "ceil( amount )", type: "p LENGTH 6 DECIMALS 0"},
    {column: "floor( CAST( id AS DEC( 10,2 ) ) )", type: "p LENGTH 5 DECIMALS 0"},
    {column: "length( id )", type: "i"},
    {column: "instr( id, 'x' )", type: "i"},
    {column: "concat( id, 'x' )", type: "c LENGTH 11"},
    {column: "concat( id, code )", type: "c LENGTH 14"},
    {column: "concat( id, text )", type: "string"},
    {column: "concat_with_space( id, 'x', 3 )", type: "c LENGTH 14"},
    {column: "left( id, 3 )", type: "c LENGTH 3"},
    {column: "lpad( id, 15, '0' )", type: "c LENGTH 15"},
    {column: "ltrim( code, '0' )", type: "c LENGTH 4"},
    {column: "upper( 'abc' )", type: "c LENGTH 3"},
    {column: "dats_add_days( day, 1 )", type: "d"},
    {column: "replace( id, 'x', 'yy' )", type: "c LENGTH 20"},
    {column: "replace( id, 'xy', 'z' )", type: "c LENGTH 10"},
    {column: "replace( id, 'abc', 'yyyy' )", type: "c LENGTH 13"},
    {column: "replace( id, 'a ', 'yyy' )", type: "c LENGTH 30"},
    {column: "replace( id, 'x', 'y ' )", type: "c LENGTH 10"},
    {column: "replace( id, code, 'yy' )", type: "c LENGTH 20"},
    {column: "replace( id, 'x', id )", type: "c LENGTH 100"},
    {column: "replace( 'ab', 'abc', 'yyyy' )", type: "c LENGTH 2"},
    {column: "replace( text, 'x', 'yy' )", type: "string"},
    {column: "replace( id, @sy-uname, 'yy' )", type: undefined},
    {column: "round( qty, 1 )", type: "i"},
    {column: "round( tiny, 1 )", type: "i"},
    {column: "round( precise, 1 )", type: "decfloat34"},
    {column: "ceil( short )", type: "decfloat16"},
    {column: "greatest( id, 'x' )", type: "c LENGTH 10"},
    {column: "least( qty, 1 )", type: "i"},
    {column: "bintohex( hash )", type: "c LENGTH 20"},
    {column: "hextobin( id )", type: "x LENGTH 5"},
    {column: "initcap( id )", type: "c LENGTH 10"},
    {column: "uuid( )", type: "x LENGTH 16"},
    {column: "utcl_current( )", type: "utclong"},
    {column: "is_valid( day )", type: "i"},
    {column: "extract_year( day )", type: "i"},
    {column: "add_days( day, 1 )", type: "d"},
    {column: "monthname( day )", type: "c LENGTH 9"},
    {column: "tstmp_current_utctimestamp( )", type: "p LENGTH 8 DECIMALS 0"},
    {column: "to_clob( id )", type: "string"},
    {column: "abap_system_timezone( )", type: "c LENGTH 6"},
    {column: "dats_to_datn( dats = day )", type: "d"},
    {column: "tstmpl_from_utcl( utcl = utcl_current( ) )", type: "p LENGTH 11 DECIMALS 7"},
    {column: "unit_conversion( quantity = amount, source_unit = CAST( 'KG' AS UNIT ), target_unit = CAST( 'G' AS UNIT( 3 ) ) )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "currency_conversion( source_currency = CAST( 'EUR' AS CUKY ), amount = amount, target_currency = CAST( 'USD' AS CUKY ), exchange_rate_date = day )", type: "p LENGTH 6 DECIMALS 2"},
    // aggregation and window functions
    {column: "string_agg( id, ',' )", type: "string"},
    {column: "median( qty )", type: "i"},
    {column: "stddev( ratio )", type: "f"},
    {column: "corr( qty, qty )", type: "f"},
    {column: "row_number( ) OVER( ORDER BY id )", type: "int8"},
    {column: "lead( id ) OVER( ORDER BY id )", type: "c LENGTH 10"},
    {column: "lag( 'a', 1, 'abc' ) OVER( ORDER BY id )", type: "c LENGTH 3"},
    {column: "first_value( amount ) OVER( ORDER BY id )", type: "p LENGTH 6 DECIMALS 2"},
    // CAST
    {column: "CAST( qty AS CHAR( 11 ) )", type: "c LENGTH 11"},
    {column: "CAST( qty + 1 AS CHAR( 11 ) )", type: "c LENGTH 11"},
    {column: "CAST( id AS CHAR )", type: "c LENGTH 10"},
    {column: "CAST( qty AS CHAR )", type: "c LENGTH 11"},
    {column: "CAST( tiny AS CHAR )", type: "c LENGTH 3"},
    {column: "CAST( small AS CHAR )", type: "c LENGTH 6"},
    {column: "CAST( big AS CHAR )", type: "c LENGTH 20"},
    {column: "CAST( ratio AS CHAR )", type: "c LENGTH 24"},
    {column: "CAST( short AS CHAR )", type: "c LENGTH 43"},
    {column: "CAST( amount AS CHAR )", type: "c LENGTH 13"},
    {column: "CAST( CAST( id AS DEC( 10,2 ) ) AS CHAR )", type: "c LENGTH 12"},
    {column: "CAST( amount + 1 AS CHAR )", type: "c LENGTH 15"},
    {column: "CAST( qty + qty AS CHAR )", type: "c LENGTH 11"},
    {column: "CAST( qty AS NUMC )", type: undefined},
    {column: "CAST( qty AS DEC )", type: "p LENGTH 6 DECIMALS 0"},
    {column: "CAST( tiny AS DEC )", type: "p LENGTH 2 DECIMALS 0"},
    {column: "CAST( big AS QUAN )", type: "p LENGTH 10 DECIMALS 0"},
    {column: "CAST( ratio AS DEC )", type: "p LENGTH 16 DECIMALS 0"},
    {column: "CAST( day AS DEC )", type: "p LENGTH 5 DECIMALS 0"},
    {column: "CAST( amount AS CURR )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "CAST( qty AS DEC( 13,2 ) )", type: "p LENGTH 7 DECIMALS 2"},
    {column: "CAST( qty AS DEC( 10 ) )", type: "p LENGTH 6 DECIMALS 0"},
    {column: "CAST( id AS NUMC( 5 ) )", type: "n LENGTH 5"},
    {column: "CAST( id AS DATS )", type: "d"},
    {column: "CAST( qty AS FLTP )", type: "f"},
    {column: "CAST( qty AS INT8 )", type: "int8"},
    {column: "CAST( id AS TIMS )", type: "t"},
    {column: "CAST( id AS CLNT )", type: "c LENGTH 3"},
    {column: "CAST( id AS LANG )", type: "c LENGTH 1"},
    {column: "CAST( id AS CUKY )", type: "c LENGTH 5"},
    {column: "CAST( qty AS D16N )", type: "decfloat16"},
    {column: "CAST( qty AS D34N )", type: "decfloat34"},
    {column: "CAST( day AS DATN )", type: "d"},
    {column: "CAST( CAST( id AS TIMS ) AS TIMN )", type: "t"},
    {column: "CAST( utcl_current( ) AS UTCL )", type: "utclong"},
    {column: "CAST( qty AS SSTRING )", type: "string"},
    {column: "CAST( id AS SSTRING( 20 ) )", type: "string"},
    {column: "CAST( id AS SSTRING( @sy-abcde ) )", type: "string"},
    {column: "CAST( id AS UNIT( 2 ) )", type: "c LENGTH 2"},
    {column: "CAST( id AS UNIT( 3 ) )", type: "c LENGTH 3"},
    {column: "CAST( NULL AS UNIT( 3 ) )", type: "c LENGTH 3"},
    {column: "CAST( 'KG' AS UNIT )", type: "c LENGTH 2"},
    {column: "CAST( 'KGM' AS UNIT )", type: "c LENGTH 3"},
    {column: "CAST( CAST( id AS UNIT( 2 ) ) AS UNIT )", type: "c LENGTH 2"},
    {column: "CAST( hash AS RAW )", type: "x LENGTH 10"},
    {column: "CAST( note AS STRING )", type: "string"},
    // the length is not known here
    {column: "CAST( id AS UNIT )", type: undefined},
    {column: "CAST( id AS UNIT( 5 ) )", type: undefined},
    {column: "CAST( id AS CHAR( +2 ) )", type: undefined},
    {column: "CAST( id AS CHAR( @( 2 ) ) )", type: undefined},
    // the packed type of DIVISION
    {column: "division( qty, 2, 3 )", type: "p LENGTH 7 DECIMALS 3"},
    {column: "division( qty, 2, 0 )", type: "p LENGTH 6 DECIMALS 0"},
    {column: "division( qty, 2, 6 )", type: "p LENGTH 9 DECIMALS 6"},
    {column: "division( tiny, 2, 3 )", type: "p LENGTH 4 DECIMALS 3"},
    {column: "division( small, 2, 3 )", type: "p LENGTH 5 DECIMALS 3"},
    {column: "division( big, 2, 3 )", type: "p LENGTH 12 DECIMALS 3"},
    {column: "division( qty + 1, 2, 3 )", type: "p LENGTH 8 DECIMALS 3"},
    {column: "division( amount, 2, 3 )", type: "p LENGTH 7 DECIMALS 3"},
    {column: "division( qty, amount, 3 )", type: "p LENGTH 8 DECIMALS 3"},
    {column: "division( CAST( id AS DEC( 10,2 ) ), 2, 0 )", type: "p LENGTH 5 DECIMALS 0"},
    {column: "division( amount, 2, 23 )", type: undefined},
    {column: "division( ratio, 2, 3 )", type: undefined},
  ];

  for (const {column, type} of expressions) {
    it(`${column}, column of an internal table`, () => {
      const found = findType(`SELECT ${column} AS p FROM zorders INTO TABLE @DATA(v).`, "Newest");
      const component = ((found as TableType).getRowType() as StructureType).getComponentByName("p");
      if (type === undefined) {
        expect(component).to.be.instanceof(VoidType);
      } else {
        expect(component?.toABAP()).to.equal(type);
      }
    });
  }

  const typedLiterals: {literal: string, type: string}[] = [
    {literal: "CHAR`ab `", type: "c LENGTH 3"},
    {literal: "CHAR`a``b`", type: "c LENGTH 3"},
    {literal: "CLNT`100`", type: "c LENGTH 3"},
    {literal: "CUKY`EUR`", type: "c LENGTH 5"},
    {literal: "CURR`5.25`", type: "p LENGTH 2 DECIMALS 2"},
    {literal: "DATN`20240101`", type: "d"},
    {literal: "DATS`20240101`", type: "d"},
    {literal: "DEC`12345`", type: "p LENGTH 3 DECIMALS 0"},
    {literal: "DECFLOAT16`5.25`", type: "decfloat16"},
    {literal: "DECFLOAT34`1E3`", type: "decfloat34"},
    {literal: "D16N`5.25`", type: "decfloat16"},
    {literal: "D34N`5.25`", type: "decfloat34"},
    {literal: "D16D`5.25`", type: "decfloat16"},
    {literal: "D34D`5.25`", type: "decfloat34"},
    {literal: "D16R`5.25`", type: "decfloat16"},
    {literal: "D34R`5.25`", type: "decfloat34"},
    {literal: "FLTP`1E3`", type: "f"},
    {literal: "INT4`5`", type: "i"},
    {literal: "INT8`5`", type: "int8"},
    {literal: "LANG`E`", type: "c LENGTH 1"},
    {literal: "NUMC`012`", type: "n LENGTH 3"},
    {literal: "QUAN`5.25`", type: "p LENGTH 2 DECIMALS 2"},
    {literal: "RAW`FF00`", type: "x LENGTH 2"},
    {literal: "SSTRING`ab`", type: "string"},
    {literal: "TIMN`100000`", type: "t"},
    {literal: "TIMS`100000`", type: "t"},
    {literal: "UNIT`KG`", type: "c LENGTH 2"},
    {literal: "UTCLONG`2024-01-01 10:00:00`", type: "utclong"},
  ];

  for (const {literal, type} of typedLiterals) {
    it(`${literal}, the same type as an operand`, () => {
      const select = `SELECT ${literal} AS a, coalesce( ${literal}, ${literal} ) AS b,
        CASE WHEN qty = 1 THEN ${literal} ELSE ${literal} END AS c,
        CASE ${literal} WHEN ${literal} THEN 1 END AS d FROM zorders INTO TABLE @DATA(v).`;
      expect(columnsOf(select)).to.deep.equal([`a TYPE ${type}`, `b TYPE ${type}`, `c TYPE ${type}`, "d TYPE i"]);
    });
  }

  it("a host variable has the digits of the dictionary only if its type is from there", () => {
    const calculate = (declaration: string) => typeOf(`${declaration}
SELECT SINGLE @h * tiny + 1 AS p FROM zorders INTO @DATA(v).`);
    // 10 digits, the type itself has 11 at most
    expect(calculate("DATA h TYPE zamounts-amount.")).to.equal("p LENGTH 8 DECIMALS 2");
    expect(calculate("TYPES ty TYPE zamounts-amount.\nDATA h TYPE ty.")).to.equal("p LENGTH 8 DECIMALS 2");
    expect(calculate("SELECT SINGLE amount, tiny FROM zamounts INTO @DATA(row).\nDATA(h) = row-amount.")).to.equal("p LENGTH 8 DECIMALS 2");
    expect(calculate("DATA h TYPE p LENGTH 6 DECIMALS 2.")).to.equal("p LENGTH 9 DECIMALS 2");
    expect(calculate("SELECT SINGLE MAX( amount ) FROM zamounts INTO @DATA(h).")).to.equal("p LENGTH 9 DECIMALS 2");
  });

  it("the digits do not change the type", () => {
    const type = findType(`SELECT SINGLE amount FROM zamounts INTO @DATA(v).`, "Newest") as PackedType;
    expect(type.getDigits()).to.equal(10);
    expect(type.getLength()).to.equal(6);
    expect(type.toText()).to.equal(new PackedType(6, 2).toText());
    expect(new PackedType(6, 2).getDigits()).to.equal(11);
  });

  it("the other columns keep the type", () => {
    const type = findType(`SELECT id, amount + id AS p, qty + 1 AS q FROM zorders INTO TABLE @DATA(v).`, "Newest") as TableType;
    const row = type.getRowType() as StructureType;
    expect(row.getComponentByName("id")?.toABAP()).to.equal("c LENGTH 10");
    expect(row.getComponentByName("p")).to.be.instanceof(VoidType);
    expect(row.getComponentByName("q")?.toABAP()).to.equal("i");
  });

  it("an unknown component of the row is reported", () => {
    for (const column of ["qty + 1 AS p", "amount + 1 AS p", "'abc' AS p"]) {
      expect(messages(`SELECT id, ${column} FROM zorders INTO TABLE @DATA(tab).
LOOP AT tab INTO DATA(row).
  row-p = 2.
  row-nonexist = 2.
ENDLOOP.`)).to.deep.equal([`Component "nonexist" not found in structure`]);
    }
  });

  it("the columns of an internal table, expressions from a join", () => {
    const select = `SELECT o~id, p~qty + 1 AS q, o~id && p~id AS both FROM zorders AS o
      INNER JOIN zorders AS p ON p~id = o~id INTO TABLE @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "q TYPE i", "both TYPE c LENGTH 20"]);
  });

  it("a column in parentheses keeps its name", () => {
    expect(columnsOf(`SELECT id, ( qty ) FROM zorders INTO TABLE @DATA(v).`)).to.deep.equal(["id TYPE c LENGTH 10", "qty TYPE i"]);
    expect(columnsOf(`SELECT ( qty ) FROM zorders INTO TABLE @DATA(v).`)).to.deep.equal(["qty TYPE i"]);
  });

  it("no blank between the comma and the parenthesis, the alias name is used", () => {
    expect(columnsOf(`SELECT id,( qty ) AS a,( 5 ) AS b,( qty + 1 ) AS c, 'x' AS d FROM zorders INTO TABLE @DATA(v).`))
      .to.deep.equal(["id TYPE c LENGTH 10", "a TYPE i", "b TYPE i", "c TYPE i", "d TYPE c LENGTH 1"]);
  });

  it("a single expression without an alias name, the row is not a structure", () => {
    for (const [column, type] of [["qty + 1", "i"], ["5", "i"], ["'abc'", "c LENGTH 3"], ["@sy-uname", "c LENGTH 12"], ["MAX( qty )", "i"]]) {
      const found = findType(`SELECT ${column} FROM zorders INTO TABLE @DATA(v).`, "Newest") as TableType;
      expect(found.getRowType().toABAP()).to.equal(type);
    }
  });

  it("expressions, work area, list of targets and loop", () => {
    expect(typeOf(`SELECT SINGLE qty + 1 AS p FROM zorders INTO @DATA(v).`)).to.equal("i");
    expect(columnsOf(`SELECT SINGLE id, 'abc' AS p FROM zorders INTO @DATA(v).`)).to.deep.equal(["id TYPE c LENGTH 10", "p TYPE c LENGTH 3"]);
    expect(typeOf(`SELECT SINGLE id && 'x', 5 FROM zorders INTO (@DATA(v), @DATA(w)).`)).to.equal("c LENGTH 11");
    expect(columnsOf(`SELECT id, qty + 1 AS p FROM zorders INTO @DATA(v).\nENDSELECT.`)).to.deep.equal(["id TYPE c LENGTH 10", "p TYPE i"]);
  });

  // UNION, INTERSECT and EXCEPT, the common type of all the selects
  const setOperations: {lists: string[], columns: string[]}[] = [
    {lists: ["'a' AS p", "UNION", "'abc' AS p"], columns: ["p TYPE c LENGTH 3"]},
    {lists: ["'a' AS p", "UNION", "'abc' AS p", "UNION ALL", "id AS p"], columns: ["p TYPE c LENGTH 10"]},
    {lists: ["id AS p, qty + 1 AS q", "UNION", "'abc' AS p, big AS q"], columns: ["p TYPE c LENGTH 10", "q TYPE int8"]},
    {lists: ["left( id, 1 ) AS p", "INTERSECT", "id AS p"], columns: ["p TYPE c LENGTH 10"]},
    {lists: ["'a' AS p", "EXCEPT", "id AS p"], columns: ["p TYPE c LENGTH 10"]},
    {lists: ["id", "UNION", "id && 'x' AS id"], columns: ["id TYPE c LENGTH 11"]},
    {lists: ["MAX( day ) AS p, code", "UNION", "day AS p, code"], columns: ["p TYPE d", "code TYPE n LENGTH 4"]},
    {lists: ["amount AS p", "UNION", "amount AS p"], columns: ["p TYPE p LENGTH 6 DECIMALS 2"]},
    {lists: ["amount AS p", "UNION", "amount + 1 AS p"], columns: ["p TYPE p LENGTH 7 DECIMALS 2"]},
  ];

  for (const {lists, columns} of setOperations) {
    it(`${lists.join(" ")}, columns of an internal table`, () => {
      const selects = lists.map((list, i) => i % 2 === 0 ? `SELECT ${list} FROM zorders` : list).join(" ");
      expect(columnsOf(`${selects} INTO TABLE @DATA(v).`)).to.deep.equal(columns);
    });
  }

  it("UNION, selects in parentheses, FIELDS and a work area", () => {
    expect(columnsOf(`SELECT 'a' AS p FROM zorders
      UNION ( SELECT 'abc' AS p FROM zorders UNION SELECT id AS p FROM zorders ) INTO TABLE @DATA(v).`))
      .to.deep.equal(["p TYPE c LENGTH 10"]);
    expect(columnsOf(`SELECT FROM zorders FIELDS 'a' AS p UNION SELECT FROM zorders FIELDS id AS p INTO TABLE @DATA(v).`))
      .to.deep.equal(["p TYPE c LENGTH 10"]);
    expect(columnsOf(`SELECT 'a' AS p, qty FROM zorders UNION SELECT id AS p, qty FROM zorders INTO @DATA(v).\nENDSELECT.`))
      .to.deep.equal(["p TYPE c LENGTH 10", "qty TYPE i"]);
  });

  it("UNION, a column is void if the type is not known in one of the selects", () => {
    const row = (findType(`SELECT id, id AS p FROM zorders UNION SELECT id, replace( id, @sy-uname, 'yy' ) AS p FROM zorders INTO TABLE @DATA(v).`, "Newest") as TableType)
      .getRowType() as StructureType;
    expect(row.getComponentByName("id")?.toABAP()).to.equal("c LENGTH 10");
    expect(row.getComponentByName("p")).to.be.instanceof(VoidType);
  });

  it("a number as a column does not void the type of the others", () => {
    const type = findType(`SELECT SINGLE FROM zorders FIELDS id, abs( qty - 1 ) AS a, SUM( qty ) AS s GROUP BY id, qty INTO @DATA(v).`, "Newest");
    expect(type).to.be.instanceof(StructureType);
    expect((type as StructureType).getComponentByName("s")?.toABAP()).to.equal("i");
  });

  it("a number as a column is counted, list of targets", () => {
    for (const list of ["5, id", "id, 5", "( 5 ), id", "id,( 5 )"]) {
      expect(typeOf(`SELECT SINGLE ${list} FROM zorders INTO (@DATA(v), @DATA(w)).`)).to.not.equal(undefined);
    }
  });

  it("an unknown column behind a number", () => {
    const reg = new Registry(new Config(JSON.stringify({...Config.getDefault().get(), rules: {check_syntax: true}})));
    reg.addFile(new MemoryFile("zfoobar.prog.abap", "DELETE FROM zorders WHERE 1 + qty > 5.\nDELETE FROM zorders WHERE 1 + nope > 5."));
    reg.addFile(new MemoryFile("zorders.tabl.xml", table)).parse();
    const issues = reg.findIssues().filter(i => i.getFilename() === "zfoobar.prog.abap");
    expect(issues.map(i => [i.getStart().getRow(), i.getMessage()])).to.deep.equal([[2, "checkFields, field NOPE not found"]]);
  });
});

describe("syntax, SELECT, types of inline declarations by data source", () => {
  const join = "FROM zorders AS o INNER JOIN zsmall AS s ON o~id = s~id";
  const cte = "WITH +c AS ( SELECT id, qty FROM zorders )";
  const idAndQty = ["id TYPE c LENGTH 10", "qty TYPE i"];

  /** "name( columns )" for the structures of the row "v" */
  function rowOf(select: string): string[] {
    const type = findType(select, "Newest");
    const row = type instanceof TableType ? type.getRowType() : type;
    expect(row).to.be.instanceof(StructureType);
    const names = (s: StructureType) => s.getComponents().map(c => c.name.toLowerCase());
    return (row as StructureType).getComponents().map(({name, type}) =>
      name.toLowerCase() + (type instanceof StructureType ? `( ${names(type).slice(0, 2).join(" ")} )` : ""));
  }

  it("work area with a join", () => {
    for (const select of [
      `SELECT SINGLE o~id, s~total AS qty ${join} INTO @DATA(v).`,
      `SELECT SINGLE o~id, s~total AS qty ${join} INTO @FINAL(v).`,
      `SELECT o~id, s~total AS qty ${join} INTO @DATA(v).\nENDSELECT.`,
      `SELECT o~id, s~total AS qty INTO @DATA(v) ${join}.\nENDSELECT.`,
      `SELECT ${join} FIELDS o~id, s~total AS qty INTO @DATA(v).\nENDSELECT.`,
      `SELECT o~id, s~total AS qty FROM zorders AS o LEFT OUTER JOIN zsmall AS s ON o~id = s~id INTO @DATA(v).\nENDSELECT.`,
      `SELECT o~id, s~total AS qty FROM zorders AS o RIGHT OUTER JOIN zsmall AS s ON o~id = s~id INTO @DATA(v).\nENDSELECT.`,
      `SELECT o~id, s~total AS qty FROM zorders AS o CROSS JOIN zsmall AS s INTO @DATA(v).\nENDSELECT.`,
      `SELECT zorders~id, qty FROM zorders INNER JOIN zsmall ON zorders~id = zsmall~id INTO @DATA(v).\nENDSELECT.`,
    ]) {
      expect(columnsOf(select), select).to.deep.equal(idAndQty);
    }
  });

  it("work area with a join, a single column is not a structure", () => {
    expect(typeOf(`SELECT SINGLE o~id ${join} INTO @DATA(v).`)).to.equal("c LENGTH 10");
    expect(typeOf(`SELECT SINGLE s~total AS x ${join} INTO @DATA(v).`)).to.equal("i");
    expect(typeOf(`SELECT SINGLE o~id && s~id ${join} INTO @DATA(v).`)).to.equal("c LENGTH 20");
    expect(typeOf(`SELECT SINGLE COUNT( * ) ${join} INTO @DATA(v).`)).to.equal("int8");
    expect(columnsOf(`SELECT o~id ${join} INTO TABLE @DATA(v).`)).to.deep.equal(["id TYPE c LENGTH 10"]);
  });

  it("all the columns of a join, a structure for each data source", () => {
    for (const list of ["*", "o~*, s~*"]) {
      expect(rowOf(`SELECT SINGLE ${list} ${join} INTO @DATA(v).`)).to.deep.equal(["o( id qty )", "s( id total )"]);
      expect(rowOf(`SELECT ${list} ${join} INTO TABLE @DATA(v).`)).to.deep.equal(["o( id qty )", "s( id total )"]);
    }
    expect(rowOf(`SELECT * FROM zorders INNER JOIN zsmall AS s ON zorders~id = s~id INTO TABLE @DATA(v).`))
      .to.deep.equal(["zorders( id qty )", "s( id total )"]);
    expect(rowOf(`SELECT * FROM zorders AS o INNER JOIN ( zsmall AS s INNER JOIN zsmall AS t ON s~id = t~id ) ON o~id = s~id
      INTO TABLE @DATA(v).`)).to.deep.equal(["o( id qty )", "s( id total )", "t( id total )"]);
  });

  it("alias~* alone, the columns are not nested", () => {
    const columns = ["id TYPE c LENGTH 10", "total TYPE i"];
    expect(columnsOf(`SELECT s~* FROM zsmall AS s INTO TABLE @DATA(v).`)).to.deep.equal(columns);
    expect(columnsOf(`SELECT SINGLE s~* FROM zsmall AS s INTO @DATA(v).`)).to.deep.equal(columns);
    expect(columnsOf(`SELECT s~* FROM zsmall AS s INTO @DATA(v).\nENDSELECT.`)).to.deep.equal(columns);
    expect(columnsOf(`SELECT zsmall~* FROM zsmall INTO TABLE @DATA(v).`)).to.deep.equal(columns);
    expect(columnsOf(`SELECT s~* ${join} INTO TABLE @DATA(v).`)).to.deep.equal(columns);
  });

  it("alias~* with other columns, a structure with the name of the alias", () => {
    expect(rowOf(`SELECT s~*, o~qty ${join} INTO TABLE @DATA(v).`)).to.deep.equal(["s( id total )", "qty"]);
    expect(rowOf(`SELECT SINGLE o~qty, s~* ${join} INTO @DATA(v).`)).to.deep.equal(["qty", "s( id total )"]);
    expect(rowOf(`SELECT s~*, s~id, 1 AS x FROM zsmall AS s INTO TABLE @DATA(v).`)).to.deep.equal(["s( id total )", "id", "x"]);
    expect(rowOf(`SELECT zsmall~*, 1 AS x FROM zsmall INTO TABLE @DATA(v).`)).to.deep.equal(["zsmall( id total )", "x"]);
  });

  it("a common table expression", () => {
    for (const select of [
      `SELECT id, qty FROM +c INTO TABLE @DATA(v).`,
      `SELECT * FROM +c INTO TABLE @DATA(v).`,
      `SELECT +c~* FROM +c INTO TABLE @DATA(v).`,
      `SELECT x~* FROM +c AS x INTO TABLE @DATA(v).`,
      `SELECT FROM +c FIELDS +c~id, qty INTO TABLE @DATA(v).`,
      `SELECT * FROM +c INTO @DATA(v).\nENDWITH.`,
      `SELECT id, x~qty FROM +c AS x INTO @FINAL(v).\nENDWITH.`,
    ]) {
      expect(columnsOf(`${cte} ${select}`), select).to.deep.equal(idAndQty);
    }
    expect(typeOf(`${cte} SELECT qty FROM +c INTO @DATA(v).\nENDWITH.`)).to.equal("i");
    expect(typeOf(`${cte} SELECT id, qty FROM +c INTO (@DATA(w), @DATA(v)).\nENDWITH.`)).to.equal("i");
    expect(columnsOf(`WITH +c AS ( SELECT id FROM zorders ) SELECT * FROM +c INTO @DATA(v).\nENDWITH.`)).to.deep.equal(["id TYPE c LENGTH 10"]);
  });

  it("the columns of a common table expression", () => {
    const total = ["id TYPE c LENGTH 10", "total TYPE i"];
    const lists: {definition: string, columns: string[]}[] = [
      {definition: "+c AS ( SELECT * FROM zsmall )", columns: total},
      {definition: "+c AS ( SELECT s~* FROM zsmall AS s )", columns: total},
      {definition: "+c AS ( SELECT FROM zorders FIELDS id, qty )", columns: idAndQty},
      {definition: "+c AS ( SELECT DISTINCT id, ( qty ) FROM zorders )", columns: idAndQty},
      {definition: `+c AS ( SELECT s~*, o~qty ${join} )`, columns: [...total, "qty TYPE i"]},
      {definition: "+c( x, y ) AS ( SELECT id, qty FROM zorders )", columns: ["x TYPE c LENGTH 10", "y TYPE i"]},
      {definition: "+c( x, y ) AS ( SELECT * FROM zsmall )", columns: ["x TYPE c LENGTH 10", "y TYPE i"]},
      {definition: `+c( x, y ) AS ( SELECT o~id, s~id ${join} )`, columns: ["x TYPE c LENGTH 10", "y TYPE c LENGTH 10"]},
      {definition: "+c( x, n ) AS ( SELECT id, COUNT( * ) FROM zorders GROUP BY id )", columns: ["x TYPE c LENGTH 10", "n TYPE int8"]},
      {definition: "+c AS ( SELECT id && 'x' AS y, 'ab ' AS z, MAX( day ) AS d FROM zorders GROUP BY id )",
        columns: ["y TYPE c LENGTH 11", "z TYPE c LENGTH 3", "d TYPE d"]},
      {definition: "+b AS ( SELECT id, qty FROM zorders ), +c AS ( SELECT qty AS n, id FROM +b )", columns: ["n TYPE i", "id TYPE c LENGTH 10"]},
      {definition: "+b AS ( SELECT id, qty FROM zorders ), +c AS ( SELECT +b~*, 1 AS one FROM +b )", columns: [...idAndQty, "one TYPE i"]},
      {definition: "+a AS ( SELECT qty FROM zorders ), +b AS ( SELECT id FROM zorders ), +c AS ( SELECT * FROM +b CROSS JOIN +a )", columns: idAndQty},
      {definition: "+c AS ( SELECT left( id, 3 ) AS p FROM zorders UNION SELECT id AS q FROM zorders )", columns: ["p TYPE c LENGTH 10"]},
      {definition: "+c AS ( SELECT left( id, 3 ) AS p FROM zorders UNION ( SELECT id AS p FROM zorders ) )", columns: ["p TYPE c LENGTH 10"]},
      {definition: "+c( x ) AS ( SELECT 'a' AS p FROM zorders UNION ALL SELECT id FROM zorders )", columns: ["x TYPE c LENGTH 10"]},
    ];
    for (const {definition, columns} of lists) {
      expect(columnsOf(`WITH ${definition} SELECT * FROM +c INTO TABLE @DATA(v).`), definition).to.deep.equal(columns);
    }
  });

  it("a common table expression in a join and in UNION", () => {
    const on = "INNER JOIN zsmall AS s";
    expect(rowOf(`${cte} SELECT * FROM +c ${on} ON +c~id = s~id INTO TABLE @DATA(v).`)).to.deep.equal(["c( id qty )", "s( id total )"]);
    expect(rowOf(`${cte} SELECT * FROM +c AS x ${on} ON x~id = s~id INTO @DATA(v).\nENDWITH.`)).to.deep.equal(["x( id qty )", "s( id total )"]);
    expect(rowOf(`${cte} SELECT +c~*, 1 AS x FROM +c INTO TABLE @DATA(v).`)).to.deep.equal(["c( id qty )", "x"]);
    expect(columnsOf(`${cte} SELECT +c~id, total AS qty FROM +c ${on} ON +c~id = s~id INTO TABLE @DATA(v).`)).to.deep.equal(idAndQty);
    // qty is not a column of the database table
    expect(columnsOf(`${cte} SELECT s~id, qty FROM +c ${on} ON +c~id = s~id INTO TABLE @DATA(v).`)).to.deep.equal(idAndQty);
    expect(columnsOf(`${cte} SELECT left( id, 1 ) AS id, qty FROM +c UNION SELECT id, total AS qty FROM zsmall INTO TABLE @DATA(v).`))
      .to.deep.equal(idAndQty);
  });

  it("the columns of a common table expression keep the number of digits", () => {
    const square = (list: string) => typeOf(`WITH +c AS ( ${list} ) SELECT p * p AS q FROM +c INTO @DATA(v).\nENDWITH.`);
    expect(square("SELECT amount AS p FROM zamounts")).to.equal("p LENGTH 11 DECIMALS 4");
    expect(square("SELECT CAST( id AS DEC( 10 ) ) AS p FROM zorders")).to.equal("p LENGTH 11 DECIMALS 0");
    expect(square("SELECT CAST( id AS DEC( 10 ) ) AS p FROM zorders UNION SELECT CAST( id AS DEC( 8 ) ) AS p FROM zorders"))
      .to.equal("p LENGTH 11 DECIMALS 0");
  });

  it("an internal table", () => {
    const data = `TYPES: BEGIN OF ty,
  id TYPE c LENGTH 10,
  qty TYPE i,
END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.\n`;
    for (const list of ["*", "t~*", "id, t~qty"]) {
      expect(columnsOf(`${data}SELECT ${list} FROM @tab AS t INTO TABLE @DATA(v).`)).to.deep.equal(idAndQty);
    }
    expect(typeOf(`${data}SELECT SINGLE qty FROM @tab AS t INTO @DATA(v).`)).to.equal("i");
    const itabJoin = "FROM @tab AS t INNER JOIN zsmall AS s ON t~id = s~id";
    expect(rowOf(`${data}SELECT * ${itabJoin} INTO TABLE @DATA(v).`)).to.deep.equal(["t( id qty )", "s( id total )"]);
    expect(columnsOf(`${data}SELECT s~id, qty ${itabJoin} INTO TABLE @DATA(v).`)).to.deep.equal(idAndQty);
  });

  it("NEW, a reference to the row or table", () => {
    const target = "INTO NEW @DATA(ref).\nDATA(v) = ref->";
    expect(typeOf(`SELECT SINGLE * FROM zsmall ${target}id.`)).to.equal("c LENGTH 10");
    expect(typeOf(`SELECT SINGLE o~id, s~total ${join} ${target}total.`)).to.equal("i");
    expect(typeOf(`SELECT SINGLE o~id ${join} ${target}*.`)).to.equal("c LENGTH 10");
    expect(columnsOf(`${cte} SELECT * FROM +c INTO TABLE NEW @DATA(ref).\nDATA(v) = ref->*.`)).to.deep.equal(idAndQty);
    expect(typeOf(`SELECT SINGLE id, total FROM zsmall INTO (NEW @DATA(w), NEW @DATA(ref)).\nDATA(v) = ref->*.`)).to.equal("i");
    expect(findType(`SELECT SINGLE * FROM voided INTO NEW @DATA(ref).\nDATA(v) = ref->field.`, "Newest")).to.be.instanceof(VoidType);
  });

  it("an unknown component is reported", () => {
    const line = (row: string) => `${row}-nonexist = 2.`;
    const loop = `LOOP AT tab INTO DATA(row).\n  ${line("row")}\nENDLOOP.`;
    for (const code of [
      `SELECT SINGLE o~id, s~total ${join} INTO @DATA(row).\n${line("row")}`,
      `SELECT SINGLE * ${join} INTO @DATA(row).\n${line("row-s")}`,
      `SELECT s~* FROM zsmall AS s INTO TABLE @DATA(tab).\n${loop}`,
      `${cte} SELECT id, qty FROM +c INTO TABLE @DATA(tab).\n${loop}`,
      `${cte} SELECT id, qty FROM +c INTO @DATA(row).\n${line("row")}\nENDWITH.`,
    ]) {
      expect(messages(code), code).to.deep.equal([`Component "nonexist" not found in structure`]);
    }
  });

  it("void if something is not known, no errors", () => {
    const loop = "LOOP AT tab INTO DATA(row).\n  row-field = 2.\nENDLOOP.";
    for (const code of [
      `SELECT SINGLE o~id, s~field FROM zorders AS o INNER JOIN voided AS s ON o~id = s~id INTO @DATA(row).\nrow-field = 2.`,
      `SELECT SINGLE * FROM zorders AS o INNER JOIN voided AS s ON o~id = s~id INTO @DATA(row).\nrow-s-field = 2.`,
      `SELECT SINGLE s~*, o~id FROM zorders AS o INNER JOIN voided AS s ON o~id = s~id INTO @DATA(row).\nrow-s-field = 2.`,
      `SELECT v~* FROM voided AS v INTO TABLE @DATA(tab).\n${loop}`,
      `SELECT v~*, 1 AS x FROM voided AS v INTO TABLE @DATA(tab).\nLOOP AT tab INTO DATA(row).\n  row-v-field = 2.\nENDLOOP.`,
      `WITH +c AS ( SELECT * FROM voided ) SELECT * FROM +c INTO TABLE @DATA(tab).\n${loop}`,
      `WITH +c AS ( SELECT id, field FROM voided ) SELECT id, field FROM +c INTO TABLE @DATA(tab).\n${loop}`,
      `WITH +c AS ( SELECT * FROM voided ), +d AS ( SELECT field FROM +c ) SELECT * FROM +d INTO TABLE @DATA(tab).\n${loop}`,
      `WITH +c AS ( SELECT (list) FROM zorders ) SELECT * FROM +c INTO TABLE @DATA(tab).\n${loop}`.replace(/^/, "DATA list TYPE string.\n"),
      `WITH +c AS ( SELECT id, @sy-uname AS u FROM zorders ) SELECT * FROM +c INTO TABLE @DATA(tab).
LOOP AT tab INTO DATA(row).
  row-u = 2.
ENDLOOP.`,
      `SELECT * FROM zorders\\_assoc AS a INTO TABLE @DATA(tab).\n${loop}`,
      `SELECT field FROM zorders\\_assoc AS a INTO TABLE @DATA(tab).\n${loop}`,
      `DATA it TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.\nSELECT * FROM @it AS t INTO TABLE @DATA(tab).\n${loop}`,
    ]) {
      expect(messages(code), code).to.deep.equal([]);
    }
  });

  it("only the type of one column is not known", () => {
    const row = (findType(`WITH +c AS ( SELECT id, replace( id, @sy-uname, 'yy' ) AS p FROM zorders )
      SELECT * FROM +c INTO TABLE @DATA(v).`, "Newest") as TableType).getRowType() as StructureType;
    expect(row.getComponentByName("id")?.toABAP()).to.equal("c LENGTH 10");
    expect(row.getComponentByName("p")).to.be.instanceof(VoidType);
  });

  it("the group of an include is not a column of a common table expression", () => {
    const fields = field("NODE", "<KEYFLAG>X</KEYFLAG><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>")
      + field(".INCLUDE", "<PRECFIELD>ZSMALL</PRECFIELD><GROUPNAME>GRP</GROUPNAME>");
    const grouped = table.replace(/ZORDERS/g, "ZGROUPED").replace(/<DD03P>[\s\S]*<\/DD03P>/, fields);
    const run = (code: string) => {
      const reg = buildRegistry(code, "Newest");
      reg.addFile(new MemoryFile("zgrouped.tabl.xml", grouped)).parse();
      return reg.findIssues().map(i => i.getMessage());
    };
    expect(run(`SELECT SINGLE g~* FROM zgrouped AS g INTO @DATA(row).\nrow-grp-total = 2.\nrow-total = 2.`)).to.deep.equal([]);
    expect(run(`WITH +c AS ( SELECT * FROM zgrouped ) SELECT * FROM +c INTO @DATA(row).\nrow-total = 2.\nENDWITH.`)).to.deep.equal([]);
    expect(run(`WITH +c AS ( SELECT * FROM zgrouped ) SELECT * FROM +c INTO @DATA(row).\nrow-grp-total = 2.\nENDWITH.`))
      .to.deep.equal([`Component "grp" not found in structure`]);
  });
});
