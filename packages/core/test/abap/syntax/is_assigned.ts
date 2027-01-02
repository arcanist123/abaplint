import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";
import {ABAPObject} from "../../../src/objects/_abap_object";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {INode} from "../../../src/abap/nodes/_inode";
import {runProgram} from "./syntax";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_sub,
         a TYPE i,
       END OF ty_sub.
TYPES: BEGIN OF ty_row,
         sub   TYPE ty_sub,
         ref   TYPE REF TO ty_sub,
         data  TYPE REF TO data,
         texts TYPE STANDARD TABLE OF ty_sub WITH EMPTY KEY,
         name  TYPE string,
       END OF ty_row.
CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    DATA row TYPE ty_row.
    DATA dref TYPE REF TO data.
    CLASS-DATA static TYPE ty_row.
    CLASS-METHODS get RETURNING VALUE(ref) TYPE REF TO ty_row.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
CONSTANTS const TYPE string VALUE 'SUB'.
DATA row TYPE ty_row.
DATA rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA int TYPE i.
DATA name TYPE string.
DATA dref TYPE REF TO data.
DATA rref TYPE REF TO ty_row.
DATA rdref LIKE REF TO dref.
DATA oref TYPE REF TO lcl_foo.
DATA object TYPE REF TO object.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <row> TYPE ty_row.
FIELD-SYMBOLS <dref> TYPE REF TO data.
${statement}`;
  return runProgram(abap).map(i => i.getMessage());
}

function parse(abap: string) {
  const file = new MemoryFile("zfoo.prog.abap", abap);
  const obj = new Registry().addFile(file).parse().getFirstObject() as ABAPObject;
  return obj.getABAPFiles()[0].getStatements()[0];
}

function tree(node: INode | undefined): string {
  const children = node?.getChildren().map(tree) ?? [];
  return node?.get().constructor.name + (children.length > 0 ? `(${children.join(" ")})` : " " + node?.getFirstToken().getStr());
}

const notPossible = "IS ASSIGNED is only possible for a field symbol, a component or attribute given by a name in "
  + "parentheses, or a dereferenced generic reference";

describe("syntax.ts, IS ASSIGNED of a dynamic component or a dereferenced generic reference", () => {

  const names = ["row-('SUB')", "row-(name)", "row-(const)", "row-(row-name)", "row-(1)", "<row>-('SUB')", "<any>-('SUB')",
    "dref->('SUB')", "dref->(name)", "rref->('SUB')", "oref->('ROW')", "object->('ROW')", "oref->row-('SUB')",
    "lcl_foo=>static-(name)", "row-sub-('A')", "row-('SUB')-('A')", "row-ref->('A')", "row-('REF')->('A')", "row-('REF')->*",
    "dref->('REF')->*", "dref->('REF')->('A')->*", "rdref->*->('SUB')"];
  const references = ["dref->*", "oref->dref->*", "row-data->*", "<row>-data->*", "<dref>->*", "<any>->*", "lcl_foo=>static-data->*"];

  for (const operand of [...names, ...references]) {
    it("fine: " + operand, () => {
      expect(run(`IF ${operand} IS ASSIGNED. ENDIF.`)).to.deep.equal([]);
      expect(run(`IF ${operand} IS NOT ASSIGNED. ENDIF.`)).to.deep.equal([]);
      expect(run(`IF ( ${operand} ) IS ASSIGNED. ENDIF.`)).to.deep.equal([]);
    });
  }

  it("fine, a field symbol, also in parentheses", () => {
    expect(run("IF <row> IS ASSIGNED AND ( <any> ) IS NOT ASSIGNED. ENDIF.")).to.deep.equal([]);
  });

  for (const condition of ["row-('SUB') IS ASSIGNED", "dref->(name) IS NOT ASSIGNED", "dref->* IS ASSIGNED"]) {
    for (const statement of [
      "IF int = 1. ELSEIF $. ENDIF.",
      "IF int = 1 AND ( NOT $ OR $ ). ENDIF.",
      "WHILE $. ENDWHILE.",
      "CHECK $.",
      "ASSERT $.",
      "WAIT UNTIL $ UP TO 1 SECONDS.",
      "int = COND #( WHEN $ THEN 1 ).",
      "int = SWITCH #( int WHEN 1 THEN COND #( WHEN $ THEN 1 ) ).",
      "int = REDUCE i( INIT s = 0 FOR j = 1 WHILE $ NEXT s = s + 1 ).",
      "DATA(bool) = xsdbool( $ ).",
      "DATA(bool) = boolc( $ ).",
    ]) {
      const code = statement.replace(/\$/g, condition);
      it("fine: " + code, () => {
        expect(run(code)).to.deep.equal([]);
      });
    }
  }

  for (const operand of ["rref->*", "row-ref->*", "rdref->*", "dref->*(2)", "dref->*+1(2)", "dref->*->*", "row-('REF')->*->*",
    "row-('REF')->*-('A')", "row-('REF')->*->('A')", "row-('SUB')+1(2)", "row-('SUB')(2)", "dref->('A')->*+1(2)",
    "rref->*-('SUB')", "rref->*-sub-('A')", "rows[ 1 ]-('SUB')", "rows[ 1 ]-data->*", "CAST ty_row( dref )->('SUB')",
    "NEW lcl_foo( )->row-('SUB')", "lcl_foo=>get( )->('SUB')", "lcl_foo=>get( )", "( row )", "( <any>(2) )", "- row-('SUB')"]) {
    it("error, not possible: " + operand, () => {
      expect(run(`IF ${operand} IS ASSIGNED. ENDIF.`)).to.deep.equal([notPossible]);
    });
  }

  it("error, an operand that is unknown or has no components is reported once", () => {
    expect(run("IF row-(nope) IS ASSIGNED. ENDIF.")).to.deep.equal([`"nope" not found, findTop`]);
    expect(run("IF nope->('SUB') IS ASSIGNED. ENDIF.")).to.deep.equal([`"nope" not found, findTop`]);
    expect(run("IF nope->* IS ASSIGNED. ENDIF.")).to.deep.equal([`"nope" not found, findTop`]);
    expect(run("IF int-('SUB') IS ASSIGNED. ENDIF.").length).to.equal(1);
    expect(run("IF int->* IS ASSIGNED. ENDIF.").length).to.equal(1);
  });

  it("the operand has the same tree as the one of IS INITIAL, a Source", () => {
    for (const operand of ["row-('SUB')", "<any>-(name)", "dref->('SUB')", "dref->*", "<dref>->*"]) {
      const [assigned, initial] = ["ASSIGNED", "INITIAL"].map(w =>
        parse(`IF ${operand} IS ${w}.`).findFirstExpression(Expressions.Compare)?.getFirstChild());
      expect(assigned?.get()).to.be.instanceof(Expressions.Source);
      expect(tree(assigned)).to.equal(tree(initial));
    }
  });

  it("a field symbol and its static components keep their own node", () => {
    for (const operand of ["<row>", "<row>-sub", "<row>-sub-a", "<rows>[]"]) {
      const compare = parse(`IF ${operand} IS ASSIGNED.`).findFirstExpression(Expressions.Compare);
      expect(compare?.getFirstChild()?.get()).to.be.instanceof(Expressions.SourceFieldSymbolChain);
    }
  });

  it("parser error, nothing else can be assigned", () => {
    for (const operand of ["row", "row-sub", "rref->sub", "row-('SUB')-a", "dref->('REF')->a", "rows[ 1 ]", "rows[]", "1", "'A'",
      "row-( 'SUB' )", "lcl_foo=>('STATIC')"]) {
      expect(parse(`IF ${operand} IS ASSIGNED.`).get(), operand).to.be.instanceof(Unknown);
    }
    expect(parse("IF row-('SUB')IS ASSIGNED.").get()).to.be.instanceof(Unknown);
  });

});
