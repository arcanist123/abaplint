import {expect} from "chai";
import {Registry} from "../../../src";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./syntax";

const HEAD = `
TYPES ty_c1 TYPE c LENGTH 1.
TYPES ty_c9 TYPE c LENGTH 9.
TYPES ty_c10 TYPE c LENGTH 10.
TYPES ty_n1 TYPE n LENGTH 1.
TYPES: BEGIN OF ty_mx,
         a TYPE c LENGTH 4,
         i TYPE i,
       END OF ty_mx.
TYPES: BEGIN OF ty_cs,
         a TYPE c LENGTH 4,
         b TYPE n LENGTH 6,
       END OF ty_cs.
TYPES: BEGIN OF ty_s,
         c  TYPE ty_c10,
         n  TYPE n LENGTH 5,
         d  TYPE d,
         tm TYPE t,
         x  TYPE x LENGTH 4,
         s  TYPE string,
         xs TYPE xstring,
         mx TYPE ty_mx,
         cs TYPE ty_cs,
         v  TYPE voided,
       END OF ty_s.
TYPES ts TYPE STANDARD TABLE OF string WITH EMPTY KEY.
CONSTANTS two TYPE i VALUE 2.
CONSTANTS: BEGIN OF kst,
             n TYPE i VALUE 2,
           END OF kst.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS k TYPE i VALUE 2.
    CLASS-DATA sv TYPE i.
    CLASS-DATA inst TYPE REF TO lcl.
    DATA v TYPE i.
    DATA ac TYPE ty_c10.
    CLASS-METHODS gets RETURNING VALUE(r) TYPE ty_s.
    CLASS-METHODS t_c1 IMPORTING p TYPE ty_c1 RETURNING VALUE(r) TYPE string.
    CLASS-METHODS t_c9 IMPORTING p TYPE ty_c9.
    CLASS-METHODS t_n1 IMPORTING p TYPE ty_n1.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD gets.
  ENDMETHOD.
  METHOD t_c1.
  ENDMETHOD.
  METHOD t_c9.
  ENDMETHOD.
  METHOD t_n1.
  ENDMETHOD.
ENDCLASS.
DATA itab TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA st TYPE ty_s.
DATA vc TYPE ty_c10.
DATA ref TYPE REF TO ty_s.
DATA rc TYPE REF TO ty_c10.
DATA rs TYPE REF TO ty_s.
DATA lo TYPE REF TO lcl.
DATA vo TYPE REF TO voided.
DATA c9 TYPE ty_c9.
DATA len TYPE i.
DATA off TYPE i.
FIELD-SYMBOLS <c> TYPE ty_c10.
FIELD-SYMBOLS <s> TYPE ty_s.
FIELD-SYMBOLS <gc> TYPE c.
FIELD-SYMBOLS <gn> TYPE n.
FIELD-SYMBOLS <gx> TYPE x.
FIELD-SYMBOLS <len> TYPE i.
`;

// a statement that does not parse has no findings, so this is checked too
function parse(abap: string) {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const object = reg.getFirstObject() as ABAPObject;
  const unknown = object.getABAPFiles()[0].getStatements().filter(s => s.get() instanceof Unknown);
  expect(unknown.map(s => s.concatTokens()).join()).to.equal("");
  return {reg, object};
}

function findings(statements: string): string[] {
  parse(HEAD + statements);
  return runProgram(HEAD + statements, [], undefined, "^(?!VOIDED)").map(i => i.getMessage());
}

/** the types of the variables K1, K2, ... as ABAP, "void" if void */
function keyTypes(statements: string): string[] {
  const {reg, object} = parse(HEAD + statements);
  const ret: string[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    for (const [name, found] of Object.entries(node.getData().vars)) {
      if (/^K\d+$/.test(name)) {
        const type = found.getType();
        ret[Number(name.substring(1))] = type.containsVoid() ? "void" : type.toABAP();
      }
    }
    node.getChildren().forEach(collect);
  };
  collect(new SyntaxLogic(reg, object).run().spaghetti.getTop());
  return ret;
}

describe("syntax, a group key from a substring whose length is only known at runtime", () => {

  const keys: {[expected: string]: string[]} = {
    "c LENGTH 1": [
      "st-c+1(len)", "st-c(len)", "st-c+off", "st-c+off(len)", "st-c+off(*)", "st-c+two(len)", "st-c+20(len)", "vc(len)", "wa-c(len)",
      "st-c(sy-tabix)", "st-c+sy-fdpos", "st-c(<len>)", "st-c(lcl=>sv)", "st-c(lo->v)", "st-c(st-mx-i)", "st-c(ref->mx-i)",
      "sy-msgv1(len)", "<c>(len)", "<c>+off", "<s>-c(len)", "<gc>(len)", "<gc>+1(2)", "rc->*(len)", "ref->c+1(len)", "ref->*-c+off",
      "lo->ac(len)", "itab[ 1 ]-c+1(len)", "itab[ 1 ]-c+off", "VALUE #( itab[ 1 ]-c(len) OPTIONAL )",
      "VALUE #( itab[ 1 ]-c(len) DEFAULT 'A' )", "CAST ty_s( ref )->c(len)", "NEW lcl( )->ac+off",
      "st-mx(len)", "st-mx+off", "st-cs(len)", "st-cs+off", "st-cs+1(len)",
    ],
    "n LENGTH 1": [
      "st-n(len)", "st-n+1(len)", "st-n+off", "st-d(len)", "st-d+off", "st-d+0(len)", "st-tm+1(len)", "sy-datum(len)", "<gn>(len)",
      "itab[ 1 ]-n+off",
    ],
    "x LENGTH 1": ["st-x(len)", "st-x+1(len)", "st-x+off", "<gx>(len)"],
    // the length is known, or there is none
    "c LENGTH 2": [
      "st-c+1(2)", "st-c+off(2)", "st-c(two)", "st-c(kst-n)", "st-c(lcl=>k)", "st-c+off(two)", "st-mx+off(2)", "itab[ 1 ]-c+off(2)",
      "itab[ 1 ]-c(two)",
    ],
    "c LENGTH 8": ["st-c+2", "st-c+two", "st-c+two(*)"],
    "c LENGTH 10": ["st-c", "st-c(*)", "lcl=>gets( )-c+1(len)", "lcl=>gets( )-c+off"],
    "n LENGTH 2": ["st-n+off(2)", "st-d+off(2)", "sy-datum+off(2)"],
    "x LENGTH 2": ["st-x+off(2)"],
    "string": ["st-s(len)", "st-s+off", "st-s+1(2)", "st-c(len) && 'a'", "|{ st-c(len) }|", "to_upper( st-c(len) )"],
    "xstring": ["st-xs(len)", "st-xs+off"],
    // the offset or length might be a constant
    "void": ["st-c(voided=>foo)", "st-c(vo->foo)", "st-c(lcl=>inst->v)", "st-c+voided=>foo", "st-v(len)"],
  };
  for (const [expected, sources] of Object.entries(keys)) {
    it("key: " + expected, () => {
      const abap = sources.map((s, i) => `LOOP AT itab INTO DATA(w${i}) GROUP BY ${s.replace("wa-", `w${i}-`)} INTO DATA(k${i}).
ENDLOOP.`).join("\n");
      expect(findings(abap).join()).to.equal("");
      const types = keyTypes(abap);
      expect(sources.map((s, i) => `${s}: ${types[i]}`)).to.deep.equal(sources.map(s => `${s}: ${expected}`));
    });
  }

  it("a constant behind a reference is not taken for a variable", () => {
    expect(keyTypes(`
LOOP AT itab INTO DATA(w0) GROUP BY st-c(lo->k) INTO DATA(k0).
ENDLOOP.`)).to.deep.equal(["void"]);
  });

  const LOOP = "LOOP AT itab INTO DATA(wa) GROUP BY ";
  const ok = [
    "st-c+1(len) INTO DATA(key). lcl=>t_c1( key ).",
    "st-c+1(len) INTO DATA(key). key = 'A'. IF key = 'ABC' OR key IS INITIAL. ENDIF. c9 = key.",
    "st-c+1(len) INTO DATA(key). DATA q LIKE key. lcl=>t_c1( q ). lcl=>t_c1( key(1) ).",
    "st-c+1(len) INTO DATA(key). LOOP AT GROUP key INTO DATA(m). c9 = m-c. ENDLOOP.",
    "st-c+1(len) DESCENDING AS TEXT INTO DATA(key). lcl=>t_c1( key ).",
    "st-c+1(len) WITHOUT MEMBERS INTO DATA(key). lcl=>t_c1( key ).",
    "st-c+1(len) ASSIGNING FIELD-SYMBOL(<key>). lcl=>t_c1( <key> ).",
    "st-c+1(len) REFERENCE INTO DATA(key). lcl=>t_c1( key->* ).",
    "st-c+1(len) INTO c9.",
    "( k = st-c+1(len) ) INTO DATA(key). lcl=>t_c1( key-k ).",
    "( k = st-c+1(len) n = st-n+off c = st-c s = GROUP SIZE ) INTO DATA(key). lcl=>t_c1( key-k ). lcl=>t_n1( key-n ).",
    "( k = st-c+1(len) ) ASSIGNING FIELD-SYMBOL(<key>). lcl=>t_c1( <key>-k ).",
    "( k = st-c+1(len) ) REFERENCE INTO DATA(key). lcl=>t_c1( key->k ).",
    "itab[ 1 ]-c+1(len) INTO DATA(key). lcl=>t_c1( key ).",
    "st-c(voided=>foo) INTO DATA(key). lcl=>t_c1( key ). lcl=>t_c9( key ).",
  ];
  for (const statement of ok) {
    it("ok: " + statement, () => {
      expect(findings(LOOP + statement + " ENDLOOP.").join()).to.equal("");
    });
  }

  const errors: {[statement: string]: string} = {
    "st-c+1(len) INTO DATA(key). lcl=>t_c9( key ).": "not compatible",
    "st-n+1(len) INTO DATA(key). lcl=>t_c1( key ).": "not compatible",
    "st-c+1(len) ASSIGNING FIELD-SYMBOL(<key>). lcl=>t_c9( <key> ).": "not compatible",
    "( k = st-c+1(len) ) INTO DATA(key). lcl=>t_c9( key-k ).": "not compatible",
    "st-c+1(len) INTO DATA(key). c9 = key+1(1).": "Offset 1 is outside",
  };
  for (const [statement, message] of Object.entries(errors)) {
    it("error: " + statement, () => {
      const messages = findings(LOOP + statement + " ENDLOOP.");
      expect(messages.length).to.equal(1, messages.join());
      expect(messages[0]).to.contain(message);
    });
  }

  it("FOR GROUPS", () => {
    const abap = (type: string) => `
DATA(z) = VALUE ts( FOR GROUPS g OF w IN itab GROUP BY ( k = w-c+1(len) ) ( ${type}( g-k ) ) ).
DATA(y) = VALUE ts( FOR GROUPS OF w IN itab GROUP BY w-c+1(len) ( w-s ) ).`;
    expect(findings(abap("lcl=>t_c1")).join()).to.equal("");
    expect(findings(abap("lcl=>t_c9")).join()).to.contain("not compatible");
  });

  it("inside of a class, attributes and generic parameters", () => {
    const abap = `
CLASS lcl_foo DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    DATA mine TYPE i.
    METHODS run IMPORTING gc TYPE c gn TYPE n gx TYPE x.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD run.
    LOOP AT itab INTO DATA(w0) GROUP BY st-c(mine) INTO DATA(k0).
    ENDLOOP.
    LOOP AT itab INTO DATA(w1) GROUP BY st-c(me->mine) INTO DATA(k1).
    ENDLOOP.
    LOOP AT itab INTO DATA(w2) GROUP BY st-c(me->v) INTO DATA(k2).
    ENDLOOP.
    LOOP AT itab INTO DATA(w3) GROUP BY gc(len) INTO DATA(k3).
    ENDLOOP.
    LOOP AT itab INTO DATA(w4) GROUP BY gn(len) INTO DATA(k4).
    ENDLOOP.
    LOOP AT itab INTO DATA(w5) GROUP BY gx+off INTO DATA(k5).
    ENDLOOP.
    LOOP AT itab INTO DATA(w6) GROUP BY st-c(k) INTO DATA(k6).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    expect(findings(abap).join()).to.equal("");
    expect(keyTypes(abap)).to.deep.equal(
      ["c LENGTH 1", "c LENGTH 1", "c LENGTH 1", "c LENGTH 1", "n LENGTH 1", "x LENGTH 1", "c LENGTH 2"]);
  });

});
