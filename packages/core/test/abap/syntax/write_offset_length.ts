import {expect} from "chai";
import {getABAPObjects} from "../../get_abap";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import * as Statements from "../../../src/abap/2_statements/statements";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";

// the position and the length in WRITE AT and ULINE AT, "WRITE AT /num->*(5) c"

const definitions = `
TYPES c5 TYPE c LENGTH 5.
TYPES: BEGIN OF ty_sub,
         n TYPE i,
       END OF ty_sub,
       BEGIN OF ty,
         c   TYPE c5,
         n   TYPE i,
         s   TYPE ty_sub,
         num TYPE REF TO i,
       END OF ty.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA snum TYPE REF TO i.
    CLASS-DATA sn TYPE i.
    DATA num TYPE REF TO i.
    DATA n TYPE i.
    METHODS get RETURNING VALUE(r) TYPE i.
    METHODS test.
ENDCLASS.
DATA c TYPE c5.
DATA z TYPE c5.
DATA i TYPE i.
DATA num TYPE REF TO i.
DATA ref TYPE REF TO ty.
DATA st TYPE ty.
DATA cr TYPE REF TO c5.
DATA rr LIKE REF TO num.
DATA dref TYPE REF TO data.
DATA lo TYPE REF TO lcl.
DATA tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
FIELD-SYMBOLS <r> TYPE REF TO i.
FIELD-SYMBOLS <i> TYPE i.
FIELD-SYMBOLS <st> TYPE ty.
FIELD-SYMBOLS <da-sh> TYPE ty.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD test.
`;

function run(code: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", `REPORT zfoo.${definitions}${code}
  ENDMETHOD.
ENDCLASS.`)).parse();
  const statements = getABAPObjects(reg)[0].getMainABAPFile()!.getStatements();
  const end = statements.length - 2;
  let start = end;
  while (!(statements[start - 1].get() instanceof Statements.MethodImplementation)) {
    start--;
  }
  return {reg, statements: statements.slice(start, end)};
}

function isWrite(code: string): boolean[] {
  return run(code).statements.map(s => s.get() instanceof Statements.Write || s.get() instanceof Statements.Uline);
}

function syntax(code: string): string[] {
  return run(code).reg.findIssues().filter(i => ["check_syntax", "unknown_types"].includes(i.getKey())).map(i => i.getMessage());
}

describe("syntax.ts, the position and length in WRITE AT and ULINE AT", () => {

  // the position and the length, all of them are possible in both statements
  const positions = [
    `num->*`,
    `num->*(5)`,
    `5(num->*)`,
    `(num->*)`,
    `num->*(num->*)`,
    `num->*(*)`,
    `num->*(**)`,
    `num->*(i)`,
    `i(num->*)`,
    `ref->*-n(ref->*-n)`,
    `ref->*-s-n`,
    `ref->num->*(ref->num->*)`,
    `ref->*-num->*`,
    `st-num->*(st-num->*)`,
    `lo->num->*`,
    `me->num->*(me->num->*)`,
    `lcl=>snum->*(lcl=>snum->*)`,
    `<r>->*(<r>->*)`,
    `<st>-num->*`,
    `rr->*->*`,
    `dref->*(dref->*)`,
    `/num->*`,
    `/num->*(5)`,
    `/num->*(*)`,
    `/num->*(**)`,
    `/(num->*)`,
    `/5(num->*)`,
    `/ref->*-n(ref->*-n)`,
    `/<r>->*(<r>->*)`,
    `/<st>-num->*(<st>-num->*)`,
    `/lcl=>snum->*(5)`,
    `/lo->num->*`,
    `/me->num->*`,
    `/rr->*->*`,
    // without a dereferenced data reference
    `5`,
    `5(3)`,
    `(5)`,
    `(*)`,
    `(**)`,
    `5(**)`,
    `i(**)`,
    `st-n(**)`,
    `i(i)`,
    `/`,
    `/5`,
    `/5(3)`,
    `/(i)`,
    `/(**)`,
    `/5(**)`,
    `/i(**)`,
    `/i`,
    `/i(i)`,
    `/I(5)`,
    `/st-n`,
    `/st-s-n(st-s-n)`,
    `/ref->n(ref->n)`,
    `/lo->n`,
    `/lcl=>sn(lcl=>sn)`,
    `/<i>(5)`,
    `/<st>-n(<st>-n)`,
    `/<da-sh>-n(<da-sh>-n)`,
    `/sy-index`,
  ];
  for (const position of positions) {
    for (const code of [`WRITE AT ${position} c.`, `ULINE AT ${position}.`]) {
      it("ok, " + code, () => {
        expect(isWrite(code)).to.deep.equal([true]);
        expect(syntax(code)).to.deep.equal([]);
      });
    }
  }

  const ok = [
    `WRITE AT num->*(5) cr->*.`,
    `WRITE AT num->*(5) cr->*(3).`,
    `WRITE AT num->*(5) cr->*+1(3).`,
    `WRITE AT num->* c NO-GAP COLOR 3.`,
    `WRITE AT num->*(5) 'A' COLOR = num->*.`,
    `WRITE AT num->*(5) '' NO-GAP.`,
    `WRITE AT / num->* COLOR 3.`,
    `WRITE: AT num->* c, AT /num->*(5) c, AT (num->*) c.`,
    `WRITE: / 'a',AT num->*(5) c.`,
    `WRITE AT: num->* c, num->*(5) c.`,
    `WRITE AT num->*(5): c, c.`,
    `ULINE AT num->*(5) NO-GAP.`,
    `ULINE: AT num->*(5), AT /num->*(3).`,
    // behind the slash the addition AT is not needed
    `WRITE /i(5) c.`,
    `WRITE /st-n c.`,
    `WRITE /num->*(5) c.`,
    `WRITE /5(num->*) c.`,
    `ULINE /num->*.`,
    // the minimum and the maximum length
    `WRITE (*) c.`,
    `WRITE (**) c.`,
    `WRITE (**)c.`,
    `WRITE (**) 'A'.`,
    `WRITE /(**) c.`,
    `WRITE 5(**) c.`,
    `WRITE /5(**) c.`,
    `WRITE /i(**) c.`,
    `WRITE: (**) c, /(**) c, 5(**) c, AT i(**) c, / c.`,
    `WRITE: / c,(**) c.`,
    `WRITE (**) c NO-GAP COLOR 3 LEFT-JUSTIFIED.`,
    `WRITE AT (**) c UNDER z.`,
    `WRITE (**) sy-uzeit ENVIRONMENT TIME FORMAT.`,
    `WRITE\n(**) c.`,
    `ULINE (*).`,
    `ULINE (**).`,
    `ULINE /(**) NO-GAP.`,
    `ULINE: (**), AT 5(**).`,
    // no position
    `WRITE num->*.`,
    `WRITE / num->*.`,
    `WRITE cr->*(3) TO c.`,
    `WRITE c TO cr->*(num->*).`,
  ];
  for (const code of ok) {
    it("ok, " + code, () => {
      expect(isWrite(code)).to.not.include(false);
      expect(syntax(code)).to.deep.equal([]);
    });
  }

  const wrong: [string, string][] = [
    [`foo->*`, `"foo" not found, findTop`],
    [`num->*(foo->*)`, `"foo" not found, findTop`],
    [`(foo->*)`, `"foo" not found, findTop`],
    [`/foo`, `"foo" not found, findTop`],
    [`/foo(5)`, `"foo" not found, findTop`],
    [`/foo->*(5)`, `"foo" not found, findTop`],
    [`/<foo>`, `"<foo>" not found, SourceFieldSymbol`],
    [`/lcl=>nope`, `Attribute or constant "nope" not found in "lcl"`],
    [`/st-nope`, `Component "nope" not found in structure`],
    [`ref->*-nope`, `Component "nope" not found in structure`],
    [`i->*`, `Not a data reference, cannot be dereferenced`],
    [`/i->*`, `Not a data reference, cannot be dereferenced`],
    [`5(i->*)`, `Not a data reference, cannot be dereferenced`],
    [`num->*-n`, `->* is not structured (IntegerType)`],
  ];
  for (const [position, message] of wrong) {
    for (const code of [`WRITE AT ${position} c.`, `ULINE AT ${position}.`]) {
      it("error, " + code, () => {
        expect(isWrite(code)).to.deep.equal([true]);
        expect(syntax(code)).to.deep.equal([message]);
      });
    }
  }

  const refused = [
    `WRITE num->* c.`,
    `WRITE num->*(5) c.`,
    `WRITE (num->*) c.`,
    `WRITE 5(num->*) c.`,
    `ULINE num->*(5).`,
    `ULINE (num->*).`,
    `WRITE AT num->* (5) c.`,
    `WRITE AT num->*( 5 ) c.`,
    `WRITE AT num->* + 1 c.`,
    `WRITE (***) c.`,
    `WRITE ( ** ) c.`,
    `WRITE (** ) c.`,
    `WRITE ( **) c.`,
    `WRITE i(**) c.`,
    `ULINE i(**).`,
    `WRITE 5 (**) c.`,
    `WRITE / (**) c.`,
    `WRITE AT i (**) c.`,
    `WRITE AT /i (**) c.`,
    `WRITE (**).`,
    `WRITE /(**).`,
    `WRITE c(**).`,
    `WRITE c+1(**).`,
    `WRITE c TO z(**).`,
    `ULINE (***).`,
    `ULINE ( ** ).`,
    `ULINE 5 (**).`,
    `WRITE AT /num->* (5) c.`,
    `WRITE AT tab[ 1 ]-n c.`,
    `WRITE AT lo->get( ) c.`,
    `WRITE AT 5(lo->get( )) c.`,
  ];
  for (const code of refused) {
    it("not parsed, " + code, () => {
      expect(isWrite(code)).to.deep.equal([false]);
    });
  }

  it("the position and the length are single chains", () => {
    const [statement] = run(`WRITE AT /ref->*-n(num->*) c.`).statements;
    const node = statement.findDirectExpression(Expressions.WriteOffsetLength);
    expect(node?.findDirectExpression(Expressions.WriteNewLinePosition)?.concatTokens()).to.equal("/ref->*-n");
    expect(node?.findDirectExpression(Expressions.SimpleFieldChain2)?.concatTokens()).to.equal("num->*");
  });

  it("the maximum length is a single token", () => {
    const [statement] = run(`WRITE AT i(**) c.`).statements;
    const node = statement.findDirectExpression(Expressions.WriteOffsetLength);
    expect(node?.getChildren().map(n => n.concatTokens())).to.deep.equal(["AT", "i", "(", "**", ")"]);
  });

  it("stars in the first column start a comment, also inside of WRITE", () => {
    const {reg, statements} = run(`WRITE (**)\n** comment\nc.`);
    expect(statements.filter(s => s.get() instanceof Statements.Write).length).to.equal(1);
    expect(statements.length).to.equal(2);
    expect(reg.findIssues().filter(i => ["check_syntax", "parser_error"].includes(i.getKey()))).to.deep.equal([]);
    expect(isWrite(`WRITE (\n**) c.`)).to.not.include(true);
  });

  it("two stars are still the operator", () => {
    const {reg, statements} = run(`i = 2 ** 3.\ni = i **\n 2.\nWRITE |{ 2 ** 3 }|.`);
    expect(statements[0].get()).to.be.instanceof(Statements.Move);
    expect(statements[1].get()).to.be.instanceof(Statements.Move);
    expect(statements[2].get()).to.be.instanceof(Statements.Write);
    expect(reg.findIssues().filter(i => ["check_syntax", "parser_error"].includes(i.getKey()))).to.deep.equal([]);
  });

  it("the names are used", () => {
    const {reg} = run(`DATA: off TYPE REF TO i, len TYPE REF TO i, pos TYPE i, unused TYPE REF TO i.
WRITE AT off->*(len->*) c.
ULINE AT /pos.`);
    const unused = reg.findIssues().filter(i => i.getKey() === "unused_variables").map(i => i.getMessage()).join();
    expect(unused).to.include("unused");
    expect(unused).to.not.match(/"(off|len|pos)"/);
  });

  it("an unknown name behind the slash is reported at the name", () => {
    const issue = run(`WRITE AT /foo(5) c.`).reg.findIssues().find(i => i.getKey() === "check_syntax");
    expect(issue?.getStart().getCol()).to.equal(11);
  });

  it("in a macro", () => {
    const code = `DEFINE out.
  WRITE AT /&1(5) c.
END-OF-DEFINITION.
`;
    expect(syntax(code + "out num->*.")).to.deep.equal([]);
    expect(syntax(code + "out foo.")).to.deep.equal([`"foo" not found, findTop`]);
  });
});
