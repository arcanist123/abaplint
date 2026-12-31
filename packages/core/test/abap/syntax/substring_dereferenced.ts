import {expect} from "chai";
import {getABAPObjects} from "../../get_abap";
import {ABAPFile} from "../../../src/abap/abap_file";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";

// a dereferenced data reference as the offset or length of a substring, "c+num->*(1)"

const definitions = `
TYPES c5 TYPE c LENGTH 5.
TYPES: BEGIN OF ty_sub,
         n TYPE i,
       END OF ty_sub,
       BEGIN OF ty,
         c   TYPE c5,
         d   TYPE c5,
         n   TYPE i,
         s   TYPE ty_sub,
         num TYPE REF TO i,
       END OF ty.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA snum TYPE REF TO i.
    DATA num TYPE REF TO i.
    DATA c TYPE c5.
    METHODS self RETURNING VALUE(r) TYPE REF TO lcl.
    METHODS struc RETURNING VALUE(r) TYPE ty.
    METHODS imp IMPORTING p TYPE clike.
    METHODS five IMPORTING p TYPE c5.
    METHODS test.
ENDCLASS.
DATA c TYPE c5.
DATA z TYPE c5.
DATA c4 TYPE c LENGTH 4.
DATA: BEGIN OF mixed,
        c TYPE c LENGTH 4,
        n TYPE i,
      END OF mixed.
DATA hx TYPE x LENGTH 5.
DATA str TYPE string.
DATA i TYPE i.
DATA num TYPE REF TO i.
DATA ref TYPE REF TO ty.
DATA st TYPE ty.
DATA cr TYPE REF TO c5.
DATA rr LIKE REF TO num.
DATA dref TYPE REF TO data.
DATA lo TYPE REF TO lcl.
DATA utc TYPE REF TO utclong.
CONSTANTS const TYPE REF TO i VALUE IS INITIAL.
DATA tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS c.
DATA lookup TYPE HASHED TABLE OF ty WITH UNIQUE KEY c.
FIELD-SYMBOLS <r> TYPE REF TO i.
FIELD-SYMBOLS <st> TYPE ty.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <any> TYPE any.
CLASS lcl IMPLEMENTATION.
  METHOD self.
  ENDMETHOD.
  METHOD struc.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD five.
  ENDMETHOD.
  METHOD test.
`;

function run(code: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", `REPORT zfoo.${definitions}${code}
  ENDMETHOD.
ENDCLASS.`)).parse();
  const file = getABAPObjects(reg)[0].getMainABAPFile()!;
  return {reg, file};
}

function unknown(file: ABAPFile): string[] {
  return file.getStatements().filter(s => s.get() instanceof Unknown).map(s => s.concatTokens());
}

function syntax(code: string): string[] {
  const {reg, file} = run(code);
  expect(unknown(file)).to.deep.equal([]);
  return reg.findIssues().filter(i => ["check_syntax", "unknown_types"].includes(i.getKey())).map(i => i.getMessage());
}

describe("syntax.ts, a dereferenced data reference as the offset or length of a substring", () => {

  const ok = [
    // the reference
    `z = c+num->*(1).`,
    `z = c+num->*.`,
    `z = c+1(num->*).`,
    `z = c(num->*).`,
    `z = c+num->*(num->*).`,
    `z = c+num->*(*).`,
    `z = c+num->*(i).`,
    `z = c+i(num->*).`,
    `z = c+ref->*-n(1).`,
    `z = c+ref->*-s-n(ref->*-n).`,
    `z = c(ref->*-s-n).`,
    `z = c+ref->num->*(1).`,
    `z = c+ref->*-num->*(1).`,
    `z = c+lo->num->*(1).`,
    `z = c+me->num->*(me->num->*).`,
    `z = c+lcl=>snum->*(lcl=>snum->*).`,
    `z = c+<r>->*(<r>->*).`,
    `z = c+<st>-num->*(1).`,
    `z = c+st-num->*(st-num->*).`,
    `z = c+rr->*->*(rr->*->*).`,
    `z = c+const->*(const->*).`,
    `z = c+dref->*(dref->*).`,
    // the field
    `z = st-c+num->*(1).`,
    `z = <c>+num->*(1).`,
    `z = <st>-c+num->*(1).`,
    `z = cr->*+num->*(1).`,
    `z = cr->*(num->*).`,
    `z = ref->c+num->*(1).`,
    `z = ref->*-c+num->*(1).`,
    `z = lo->c+num->*(1).`,
    `z = lo->self( )->c+num->*(num->*).`,
    `z = lo->struc( )-c+num->*(num->*).`,
    `z = CAST ty( ref )->c+num->*(num->*).`,
    `z = str+num->*(1).`,
    `z = str(num->*).`,
    // the bounds are left to the runtime
    `z = c+9(num->*).`,
    `z = c+num->*(9).`,
    `z = c+const->*(9).`,
    `c+num->*(9) = 'A'.`,
    `z = c(num->*) && c+4(num->*).`,
    // targets
    `c+num->*(1) = 'A'.`,
    `c+1(num->*) = 'A'.`,
    `c(num->*) = 'A'.`,
    `c+num->* = 'A'.`,
    `st-c+ref->*-n(num->*) = 'A'.`,
    `cr->*+num->*(num->*) = 'A'.`,
    `<c>+num->*(1) = 'A'.`,
    `c+num->*(1) = c+num->*(1).`,
    `hx+num->*(1) = '00'.`,
    // statements
    `WRITE c+num->*(1).`,
    `WRITE / c(num->*).`,
    `WRITE AT /1(2) c+num->*(1).`,
    `WRITE c+num->*(1) TO z+num->*(1).`,
    `CLEAR c+num->*(1).`,
    `ASSIGN c+num->*(1) TO <c>.`,
    `ASSIGN c+num->*(*) TO <c>.`,
    `ASSIGN c+1(num->*) TO <any>.`,
    `MOVE c+num->*(1) TO z.`,
    `MOVE z TO c+num->*(1).`,
    `CONCATENATE c+num->*(1) c(num->*) INTO c+num->*(2).`,
    `z = |{ c+num->*(1) }|.`,
    `z = c+num->*(1) && c(num->*).`,
    `z = to_upper( c+num->*(1) ).`,
    `lo->imp( c+num->*(1) ).`,
    `DATA(x) = |{ c+num->*(1) }|.`,
    `DATA(x) = c+num->*(1).`,
    `IF c+num->*(1) = 'A'. ENDIF.`,
    `CASE c(num->*). WHEN c+num->*(1). ENDCASE.`,
    `REPLACE 'A' WITH c+num->*(1) INTO z+num->*(1).`,
    `SHIFT c+num->*(2) LEFT.`,
    `TRANSLATE c+num->*(1) TO UPPER CASE.`,
    `OVERLAY z WITH c+num->*(1).`,
    `GET BIT num->* OF hx+num->*(1) INTO i.`,
    `PERFORM foo IN PROGRAM bar USING c+num->*(1) c(num->*).`,
    `LOOP AT tab INTO st WHERE c = c+num->*(1). ENDLOOP.`,
    `LOOP AT tab INTO st GROUP BY st-c+num->*(1). ENDLOOP.`,
    `st = tab[ c = c+num->*(1) ].`,
    `SELECT SINGLE mandt FROM t000 WHERE mandt = @c+num->*(3) INTO @DATA(x).`,
    `SELECT SINGLE mandt FROM t000 WHERE mandt = @c+1(num->*) INTO @c+num->*(3).`,
    `SELECT SINGLE mandt FROM t000 INTO z WHERE mandt = c+num->*(3).`,
    `SORT BY c+num->*(1).`,
    // calculations
    `i = i + num->*.`,
    `i = c + num->*.`,
    `i = i * num->*.`,
  ];
  for (const code of ok) {
    it("ok, " + code, () => {
      expect(syntax(code)).to.deep.equal([]);
    });
  }

  const wrong: [string, string][] = [
    [`z = c+foo->*(1).`, `"foo" not found, findTop`],
    [`z = c(foo->*).`, `"foo" not found, findTop`],
    [`c+foo->*(1) = 'A'.`, `"foo" not found, findTop`],
    [`z = c+ref->*-nope(1).`, `Component "nope" not found in structure`],
    [`z = c+i->*(1).`, `Not a data reference, cannot be dereferenced`],
    [`z = c+lo->*(1).`, `Not a data reference, cannot be dereferenced`],
    [`z = c+num->*->*(1).`, `Not a data reference, cannot be dereferenced`],
    [`z = c+num->*-n(1).`, `->* is not structured (IntegerType)`],
    [`z = c(num->*-n).`, `->* is not structured (IntegerType)`],
    [`z = c+lcl=>nope->*(1).`, `Attribute or constant "nope" not found in "lcl"`],
    [`z = c+utc->*(1).`, `"utc->*" of type utclong cannot be used as an offset or length`],
    [`z = c(utc->*).`, `"utc->*" of type utclong cannot be used as an offset or length`],
    [`z = i+num->*(1).`, `Field type "I" does not permit substrings to be accessed`],
    [`i = i(num->*).`, `Field type "I" does not permit substrings to be accessed`],
    [`i = i+num->*.`, `Field type "I" does not permit substrings to be accessed`],
    [`z = c+num->*(0).`, `Substring length must be greater than 0`],
    [`str+num->*(1) = 'A'.`, `xstring/string offset/length in writer position not possible`],
  ];
  for (const [code, message] of wrong) {
    it("error, " + code, () => {
      expect(syntax(code)).to.deep.equal([message]);
    });
  }

  // "%" is the offset or length
  const same = [
    `c(%) = mixed.`,
    `c+1(%) = mixed.`,
    `mixed = c(%).`,
    `lo->five( c(%) ).`,
    `lo->five( c+%(5) ).`,
    `lo->five( c+%(3) ).`,
    `lo->five( c+% ).`,
    `z = mixed(%).`,
    `z = mixed+%(9).`,
    `z = EXACT c5( c(%) ).`,
    `MOVE EXACT z TO c(%).`,
    `c4 = c(%).`,
    `WRITE z TO str(%).`,
  ];
  for (const code of same) {
    it("like a variable, " + code, () => {
      const expected = syntax(code.replace("%", "i"));
      expect(syntax(code.replace("%", "num->*"))).to.deep.equal(expected);
      expect(syntax(code.replace("%", "ref->*-n"))).to.deep.equal(expected);
    });
  }

  // a declaration, or a component whose offset and length are static
  const refused = [
    `z = c+num->* (1).`,
    `z = c+ num->*(1).`,
    `z = c +num->*.`,
    `i = i +num->*.`,
    `DATA x(num->*) TYPE c.`,
    `DATA x TYPE c LENGTH num->*.`,
    `DATA x TYPE i VALUE num->*.`,
    `DATA x TYPE p DECIMALS num->*.`,
    `SORT tab BY c+num->*(1).`,
    `READ TABLE tab INTO st WITH KEY c+num->*(1) = 'A'.`,
    `READ TABLE tab INTO st WITH KEY c(num->*) = 'A'.`,
    `READ TABLE tab INTO st WITH TABLE KEY k COMPONENTS c+num->*(1) = 'A'.`,
    `READ TABLE tab INTO st INDEX 1 COMPARING c+num->*(1).`,
    `READ TABLE tab INTO st INDEX 1 TRANSPORTING c(num->*).`,
    `MODIFY tab FROM st INDEX 1 TRANSPORTING c+num->*(1).`,
    `DELETE ADJACENT DUPLICATES FROM tab COMPARING c+num->*(1).`,
    `DELETE tab WHERE c(num->*) = 'A'.`,
    `LOOP AT tab INTO st WHERE c(num->*) = 'A'. ENDLOOP.`,
    `LOOP AT tab INTO st. AT NEW c+num->*(1). ENDAT. ENDLOOP.`,
    `st = tab[ c+num->*(1) = 'A' ].`,
    `st = CORRESPONDING #( st MAPPING d = c+num->*(1) ).`,
    `tab = CORRESPONDING #( tab FROM lookup USING c = c+num->*(4) ).`,
  ];
  for (const code of refused) {
    it("not parsed, " + code, () => {
      expect(unknown(run(code).file).length).to.equal(1);
    });
  }

  it("the reference is a single chain in the offset and in the length", () => {
    const {file} = run(`z = c+ref->*-n(num->*).`);
    const chains = file.getStatements().flatMap(s => [
      ...s.findAllExpressions(Expressions.FieldOffset),
      ...s.findAllExpressions(Expressions.FieldLength),
    ]).map(e => e.findDirectExpression(Expressions.SimpleFieldChain2)?.concatTokens());
    expect(chains).to.deep.equal(["ref->*-n", "num->*"]);
  });

  it("the reference is used", () => {
    const {reg} = run(`DATA: off TYPE REF TO i, len TYPE REF TO i, unused TYPE REF TO i. z = c+off->*(len->*).`);
    const unused = reg.findIssues().filter(i => i.getKey() === "unused_variables").map(i => i.getMessage());
    expect(unused.join()).to.include("unused");
    expect(unused.join()).to.not.match(/"(off|len)"/);
  });
});
