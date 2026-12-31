import {expect} from "chai";
import {Registry} from "../../../src";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./syntax";

const HEAD = `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c10 TYPE c LENGTH 10.
TYPES ty_n5 TYPE n LENGTH 5.
TYPES ty_x4 TYPE x LENGTH 4.
TYPES: BEGIN OF ty_in,
         c TYPE ty_c10,
       END OF ty_in.
TYPES: BEGIN OF ty_mx,
         a TYPE c LENGTH 4,
         i TYPE i,
       END OF ty_mx.
TYPES tt TYPE STANDARD TABLE OF ty_in WITH EMPTY KEY.
TYPES: BEGIN OF ty_s,
         x  TYPE i,
         c  TYPE ty_c10,
         n  TYPE ty_n5,
         d  TYPE d,
         tm TYPE t,
         s  TYPE string,
         h  TYPE ty_x4,
         hs TYPE xstring,
         in TYPE ty_in,
         mx TYPE ty_mx,
         t  TYPE tt,
         rs TYPE REF TO ty_in,
         rc TYPE REF TO ty_c10,
         v  TYPE voided,
       END OF ty_s.
TYPES ty_tab TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS c.
TYPES tr TYPE STANDARD TABLE OF REF TO ty_in WITH EMPTY KEY.
TYPES ts TYPE STANDARD TABLE OF string WITH EMPTY KEY.
TYPES tc2 TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
TYPES: BEGIN OF ty_st,
         c   TYPE ty_c10,
         tab TYPE ty_tab,
       END OF ty_st.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA ac TYPE ty_c10.
    CLASS-METHODS gets RETURNING VALUE(r) TYPE ty_s.
    CLASS-METHODS self RETURNING VALUE(r) TYPE REF TO lcl.
    METHODS inst RETURNING VALUE(r) TYPE ty_s.
    CLASS-METHODS t_c2 IMPORTING p TYPE ty_c2 RETURNING VALUE(r) TYPE string.
    CLASS-METHODS t_c10 IMPORTING p TYPE ty_c10 RETURNING VALUE(r) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD gets.
  ENDMETHOD.
  METHOD self.
  ENDMETHOD.
  METHOD inst.
  ENDMETHOD.
  METHOD t_c2.
  ENDMETHOD.
  METHOD t_c10.
  ENDMETHOD.
ENDCLASS.
DATA itab TYPE ty_tab.
DATA er TYPE tr.
DATA st TYPE ty_st.
DATA ref TYPE REF TO ty_st.
DATA r TYPE REF TO ty_s.
DATA vt TYPE tc2.
DATA s TYPE string.
DATA i TYPE i.
DATA off TYPE i.
DATA len TYPE i.
DATA c2 TYPE ty_c2.
FIELD-SYMBOLS <fs> TYPE ty_tab.
`;

// a statement that does not parse has no findings, so this is checked too
function expectParsed(abap: string): void {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const statements = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
  expect(statements.filter(s => s.get() instanceof Unknown).map(s => s.concatTokens()).join()).to.equal("");
}

function findings(statement: string): string[] {
  expectParsed(HEAD + statement);
  return runProgram(HEAD + statement, [], undefined, "^(?!VOIDED)").map(i => i.getMessage());
}

function typesOfZ(statement: string): string[] {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", HEAD + statement)).parse();
  const ret: string[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    const found = node.getData().vars["Z"];
    if (found) {
      ret.push(found.getType().toABAP());
    }
    node.getChildren().forEach(collect);
  };
  collect(new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti.getTop());
  return ret;
}

describe("syntax, a data object declared from a substring behind a table expression", () => {

  const declarations: {[statement: string]: string} = {
    // the type of the whole field
    "DATA(z) = itab[ 1 ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-c+1.": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-c(2).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-c(*).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-c+1(*).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-c+off(2).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-c+1(len).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-c+off(len).": "c LENGTH 10",
    "FINAL(z) = itab[ 1 ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-n+1(2).": "n LENGTH 5",
    "DATA(z) = itab[ 1 ]-d+4(2).": "d",
    "DATA(z) = itab[ 1 ]-tm(2).": "t",
    "DATA(z) = itab[ 1 ]-h+1(2).": "x LENGTH 4",
    "DATA(z) = itab[ 1 ]-s+1(2).": "string",
    "DATA(z) = itab[ 1 ]-hs+1(2).": "xstring",
    "DATA(z) = itab[ 1 ]-x(4).": "i",
    // the table and the field
    "DATA(z) = itab[ 1 ]-in-c+1(2).": "c LENGTH 10",
    "DATA(z) = st-tab[ 1 ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-t[ 1 ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = ref->tab[ 1 ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = ref->*-tab[ 1 ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = <fs>[ 1 ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = itab[ KEY k c = 'A' ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = itab[ c = 'A' ]-c+1(2).": "c LENGTH 10",
    "DATA(z) = itab[ itab[ 1 ]-x ]-c+1(2).": "c LENGTH 10",
    // also through a reference
    "DATA(z) = itab[ 1 ]-rs->c+1(2).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-rs->*-c+1(2).": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-rc->*+1(2).": "c LENGTH 10",
    "DATA(z) = er[ 1 ]->c+1(2).": "c LENGTH 10",
    "DATA(z) = er[ 1 ]->*-c+1(2).": "c LENGTH 10",
    // the operand gives # its type
    "DATA(z) = COND #( WHEN i = 1 THEN itab[ 1 ]-c+1(2) ).": "c LENGTH 10",
    "DATA(z) = COND #( WHEN i = 1 THEN itab[ 1 ]-c+1(2) ELSE c2 ).": "c LENGTH 10",
    "DATA(z) = COND #( WHEN i = 1 THEN c2 ELSE itab[ 1 ]-c+1(2) ).": "c LENGTH 2",
    "DATA(z) = COND #( LET q = itab[ 1 ]-c+1(2) IN WHEN i = 1 THEN q ).": "c LENGTH 10",
    "DATA(z) = SWITCH #( i WHEN 1 THEN itab[ 1 ]-c+1(2) ).": "c LENGTH 10",
    "DATA(z) = EXACT #( itab[ 1 ]-c+1(2) ).": "c LENGTH 10",
    "DATA(z) = REDUCE #( INIT q = itab[ 1 ]-c+1(2) FOR j = 1 UNTIL j > 3 NEXT q = q ).": "c LENGTH 10",
    "DATA(z) = VALUE #( itab[ 1 ]-c+1(2) OPTIONAL ).": "c LENGTH 10",
    "DATA(z) = VALUE #( itab[ 1 ]-c+1(2) DEFAULT c2 ).": "c LENGTH 10",
    "DATA(z) = VALUE #( itab[ 1 ]-n+1(2) OPTIONAL ).": "n LENGTH 5",
    "DATA(z) = REDUCE #( INIT q = VALUE #( itab[ 1 ]-c+1(2) OPTIONAL ) FOR j = 1 UNTIL j > 3 NEXT q = q ).": "c LENGTH 10",
    "DATA(z) = VALUE ty_c2( itab[ 1 ]-c+1(2) OPTIONAL ).": "c LENGTH 2",
    // a group key takes the type of the substring, except behind a method call
    "LOOP AT itab INTO DATA(wa) GROUP BY itab[ 1 ]-c+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 2",
    "LOOP AT itab INTO DATA(wa) GROUP BY ( k = itab[ 1 ]-n+1(2) ) INTO DATA(g). DATA(z) = g-k. ENDLOOP.": "n LENGTH 2",
    "LOOP AT itab INTO DATA(wa) GROUP BY VALUE #( itab[ 1 ]-c+1(2) OPTIONAL ) INTO DATA(z). ENDLOOP.": "c LENGTH 2",
    "LOOP AT itab INTO DATA(wa) GROUP BY CAST ty_s( r )->c+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 2",
    "LOOP AT itab INTO DATA(wa) GROUP BY CAST ty_s( r )->*-c+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 2",
    "LOOP AT itab INTO DATA(wa) GROUP BY NEW lcl( )->ac+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 2",
    "LOOP AT itab INTO DATA(wa) GROUP BY CAST lcl( lcl=>self( ) )->ac+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 2",
    "LOOP AT itab INTO DATA(wa) GROUP BY lcl=>gets( )-c+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 10",
    "LOOP AT itab INTO DATA(wa) GROUP BY lcl=>self( )->ac+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 10",
    "LOOP AT itab INTO DATA(wa) GROUP BY NEW lcl( )->inst( )-c+1(2) INTO DATA(z). ENDLOOP.": "c LENGTH 10",
    "DATA(z) = NEW lcl( )->ac+1(2).": "c LENGTH 10",
    "LOOP AT itab INTO DATA(wa) GROUP BY COND #( WHEN i = 1 THEN itab[ 1 ]-c+1(2) ) INTO DATA(z). ENDLOOP.": "c LENGTH 10",
    "LOOP AT itab INTO DATA(wa) GROUP BY - lcl=>gets( )-c+1(2) INTO DATA(z). ENDLOOP.": "p LENGTH 8 DECIMALS 0",
    // no table expression, or part of an expression
    "DATA(z) = st-c+1(2).": "c LENGTH 2",
    "DATA(z) = ref->c+1(2).": "c LENGTH 2",
    "DATA(z) = <fs>[ 1 ]-c.": "c LENGTH 10",
    "DATA(z) = itab[ 1 ]-c+1(2) && 'a'.": "string",
    "DATA(z) = - itab[ 1 ]-c+1(2).": "p LENGTH 8 DECIMALS 0",
  };
  for (const [statement, expected] of Object.entries(declarations)) {
    it("declaration: " + statement, () => {
      expect(findings(statement).join()).to.equal("");
      expect(typesOfZ(statement)).to.deep.equal([expected]);
    });
  }

  const ok = [
    "DATA(z) = itab[ 1 ]-c+1(2). lcl=>t_c10( z ).",
    "DATA(z) = itab[ 1 ]-mx+1(2). i = z-i.",
    "DATA(z) = itab[ 1 ]-v+1(2). lcl=>t_c2( z ).",
    "DATA(z) = voided=>tab[ 1 ]-c+1(2). lcl=>t_c2( z ).",
    "DATA(z) = VALUE ts( FOR q = itab[ 1 ]-c+1(2) THEN q UNTIL i = 1 ( lcl=>t_c10( q ) ) ).",
    "DATA(z) = VALUE ts( FOR w IN itab LET q = itab[ 1 ]-c+1(2) IN ( lcl=>t_c10( q ) ) ).",
    "DATA(z) = VALUE ts( FOR GROUPS g OF w IN itab GROUP BY itab[ 1 ]-c+1(2) ( lcl=>t_c2( g ) ) ).",
    // the operand itself is the substring
    "lcl=>t_c2( itab[ 1 ]-c+1(2) ).",
    "lcl=>t_c2( VALUE #( itab[ 1 ]-c+1(2) OPTIONAL ) ).",
    "lcl=>t_c10( VALUE #( itab[ 1 ]-c+1(2) OPTIONAL ) ).",
    "lcl=>t_c2( COND #( WHEN i = 1 THEN itab[ 1 ]-c+1(2) ) ).",
    "c2 = itab[ 1 ]-c+1(2).",
    "c2 = VALUE #( itab[ 1 ]-c+1(2) OPTIONAL ).",
    "vt = VALUE #( ( itab[ 1 ]-c+1(2) ) ).",
    "IF itab[ 1 ]-c+1(2) = 'AB'. ENDIF.",
  ];
  for (const statement of ok) {
    it("ok: " + statement, () => {
      expect(findings(statement).join()).to.equal("");
    });
  }

  const errors: {[statement: string]: string} = {
    "DATA(z) = itab[ 1 ]-c+1(2). lcl=>t_c2( z ).": "not compatible",
    "DATA(z) = VALUE ts( FOR q = itab[ 1 ]-c+1(2) THEN q UNTIL i = 1 ( lcl=>t_c2( q ) ) ).": "not compatible",
    "DATA(z) = VALUE ts( FOR GROUPS g OF w IN itab GROUP BY itab[ 1 ]-c+1(2) ( lcl=>t_c10( g ) ) ).": "not compatible",
    "lcl=>t_c10( itab[ 1 ]-c+1(2) ).": "not compatible",
    "DATA(z) = itab[ 1 ]-c+20(2).": "Offset 20 is outside",
    "DATA(z) = VALUE #( itab[ 1 ]-c+9(2) OPTIONAL ).": "Length 2 exceeds",
  };
  for (const [statement, message] of Object.entries(errors)) {
    it("error: " + statement, () => {
      const messages = findings(statement);
      expect(messages.length).to.equal(1, messages.join());
      expect(messages[0]).to.contain(message);
    });
  }

});
