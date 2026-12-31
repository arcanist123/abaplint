import {expect} from "chai";
import {Registry} from "../../../src";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./syntax";

const HEAD = `
CLASS lcl_top DEFINITION ABSTRACT.
ENDCLASS.
CLASS lcl_base DEFINITION INHERITING FROM lcl_top.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl_base.
ENDCLASS.
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c10 TYPE c LENGTH 10.
TYPES ty_c20 TYPE c LENGTH 20.
TYPES ty_n5 TYPE n LENGTH 5.
TYPES ty_x4 TYPE x LENGTH 4.
TYPES ty_p8 TYPE p LENGTH 8 DECIMALS 2.
TYPES ty_it TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES ty_st TYPE STANDARD TABLE OF string WITH EMPTY KEY.
TYPES: BEGIN OF ty_deep,
         a TYPE i,
         b TYPE string,
       END OF ty_deep.
TYPES: BEGIN OF ty_flat,
         a TYPE ty_c2,
         b TYPE ty_c2,
       END OF ty_flat.
TYPES: BEGIN OF ty_s,
         c    TYPE ty_c10,
         n    TYPE ty_n5,
         i    TYPE i,
         str  TYPE string,
         d    TYPE d,
         x    TYPE ty_x4,
         p    TYPE ty_p8,
         s    TYPE ty_deep,
         f    TYPE ty_flat,
         t    TYPE ty_it,
         base TYPE REF TO lcl_base,
         sub  TYPE REF TO lcl_sub,
         ri   TYPE REF TO i,
         v    TYPE voided,
       END OF ty_s.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS gs RETURNING VALUE(r) TYPE string.
    CLASS-METHODS gt RETURNING VALUE(r) TYPE ty_st.
    CLASS-METHODS t_c2 IMPORTING p TYPE ty_c2.
    CLASS-METHODS t_c10 IMPORTING p TYPE ty_c10.
    CLASS-METHODS t_n5 IMPORTING p TYPE ty_n5.
    CLASS-METHODS t_base IMPORTING p TYPE REF TO lcl_base.
    CLASS-METHODS t_any IMPORTING p TYPE any.
    CLASS-METHODS t_clike IMPORTING p TYPE clike.
    CLASS-METHODS t_table IMPORTING p TYPE ANY TABLE.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD gs.
  ENDMETHOD.
  METHOD gt.
  ENDMETHOD.
  METHOD t_c2.
  ENDMETHOD.
  METHOD t_c10.
  ENDMETHOD.
  METHOD t_n5.
  ENDMETHOD.
  METHOD t_base.
  ENDMETHOD.
  METHOD t_any.
  ENDMETHOD.
  METHOD t_clike.
  ENDMETHOD.
  METHOD t_table.
  ENDMETHOD.
ENDCLASS.
DATA tab TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA wa TYPE ty_s.
DATA c2 TYPE ty_c2.
DATA c20 TYPE ty_c20.
DATA str TYPE string.
DATA n5 TYPE ty_n5.
DATA int TYPE i.
DATA date TYPE d.
DATA x4 TYPE ty_x4.
DATA pack TYPE ty_p8.
DATA deep TYPE ty_deep.
DATA: BEGIN OF deep2,
        u TYPE i,
        v TYPE string,
      END OF deep2.
DATA flat TYPE ty_flat.
DATA: BEGIN OF mixed,
        u TYPE i,
        v TYPE ty_c2,
      END OF mixed.
DATA it TYPE ty_it.
DATA st TYPE ty_st.
DATA nested TYPE STANDARD TABLE OF ty_it WITH EMPTY KEY.
DATA sorted TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
DATA hd TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA u TYPE STANDARD TABLE OF utclong WITH EMPTY KEY.
DATA top TYPE REF TO lcl_top.
DATA base TYPE REF TO lcl_base.
DATA sub TYPE REF TO lcl_sub.
DATA obj TYPE REF TO object.
DATA ri TYPE REF TO i.
DATA rd TYPE REF TO data.
DATA rdt TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA void TYPE voided.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
`;

function parse(statement: string): {reg: Registry, obj: ABAPObject} {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", HEAD + statement)).parse() as Registry;
  const obj = reg.getFirstObject() as ABAPObject;
  // a statement that does not parse has no findings
  const unknown = obj.getABAPFiles()[0].getStatements().filter(s => s.get() instanceof Unknown);
  expect(unknown.map(s => s.concatTokens()).join()).to.equal("");
  return {reg, obj};
}

function findings(statement: string): string[] {
  parse(statement);
  return runProgram(HEAD + statement, [], undefined, "^(?!VOIDED)").map(i => i.getMessage());
}

function scopes(statement: string): ISpaghettiScopeNode[] {
  const {reg, obj} = parse(statement);
  const ret: ISpaghettiScopeNode[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    ret.push(node);
    node.getChildren().forEach(collect);
  };
  collect(new SyntaxLogic(reg, obj).run().spaghetti.getTop());
  return ret;
}

function typeOfZ(statement: string): string {
  return scopes(statement).map(s => s.getData().vars["Z"]).filter(v => v !== undefined)
    .map(v => v.getType().toABAP()).join();
}

const MESSAGE = "The operand behind DEFAULT cannot be converted to the type of the table expression";

describe("syntax, VALUE with a table expression and DEFAULT", () => {

  const defaults = ["c2", "c20", "str", "n5", "int", "'ab'", "5", "VALUE #( )", "int + 1", "str && c2", "|a|", "lcl=>gs( )",
    "VALUE #( tab[ 2 ]-i DEFAULT n5 )", "CONV #( int )", "COND #( WHEN int = 1 THEN c2 )", "xsdbool( int = 1 )", "date", "x4",
    "pack", "flat", "st[ 1 ]", "hd", "<any>", "<clike>", "void"];
  const components: {[name: string]: string} = {
    "c": "c LENGTH 10",
    "n": "n LENGTH 5",
    "i": "i",
    "str": "string",
    "d": "d",
    "x": "x LENGTH 4",
    "p": "p LENGTH 8 DECIMALS 2",
  };
  for (const name of Object.keys(components)) {
    it("an elementary component keeps its type for every default, " + name, () => {
      const code = defaults.map((def, i) => `DATA(z${i}) = VALUE #( tab[ 1 ]-${name} DEFAULT ${def} ).`).join("\n");
      expect(findings(code).join()).to.equal("");
      const vars = scopes(code).map(s => s.getData().vars).find(v => v["Z0"] !== undefined);
      expect(defaults.map((_def, i) => vars?.["Z" + i].getType().toABAP())).to.deep.equal(defaults.map(() => components[name]));
    });
  }

  const declarations: {[statement: string]: string} = {
    "FINAL(z) = VALUE #( tab[ 1 ]-c DEFAULT str ).": "c LENGTH 10",
    "DATA(z) = VALUE #( tab[ 1 ]-c OPTIONAL ).": "c LENGTH 10",
    "DATA(z) = COND #( LET x = VALUE #( tab[ 1 ]-c DEFAULT str ) IN WHEN int = 1 THEN x ).": "c LENGTH 10",
    "DATA(z) = REDUCE #( INIT x = VALUE #( tab[ 1 ]-c DEFAULT str ) FOR i = 1 UNTIL i > 2 NEXT x = x ).": "c LENGTH 10",
    "DATA(z) = VALUE #( it[ 1 ] DEFAULT str ).": "i",
    "DATA(z) = VALUE #( st[ 1 ] DEFAULT int ).": "string",
    // a type is given
    "DATA(z) = VALUE ty_c10( tab[ 1 ]-i DEFAULT str ).": "c LENGTH 10",
    "DATA(z) = VALUE ty_c2( tab[ 1 ]-c DEFAULT str ).": "c LENGTH 2",
    // the unknown type of the default does not matter, the one of the component does
    "DATA(z) = VALUE #( tab[ 1 ]-c DEFAULT void ).": "c LENGTH 10",
  };
  for (const statement of Object.keys(declarations)) {
    it("declares " + declarations[statement] + ", " + statement, () => {
      expect(findings(statement).join()).to.equal("");
      expect(typeOfZ(statement)).to.equal(declarations[statement]);
    });
  }

  it("a void component gives a void type", () => {
    const statement = "DATA(z) = VALUE #( tab[ 1 ]-v DEFAULT c2 ).";
    expect(findings(statement + "\nlcl=>t_c10( z ).").join()).to.equal("");
  });

  const valid = [
    "DATA(z) = VALUE #( tab[ 1 ]-c DEFAULT c2 ).\nlcl=>t_c10( z ).",
    "DATA(z) = VALUE #( tab[ 1 ]-n DEFAULT int ).\nlcl=>t_n5( z ).",
    "DATA(z) = VALUE #( tab[ 1 ]-base DEFAULT sub ).\nz = base.",
    // structures
    "DATA(z) = VALUE #( tab[ 1 ] DEFAULT wa ).\nz-c = c2.",
    "DATA(z) = VALUE #( tab[ 1 ] DEFAULT VALUE #( ) ).\nz-c = c2.",
    "DATA(z) = VALUE #( tab[ 1 ] DEFAULT VALUE #( c = c2 ) ).",
    "DATA(z) = VALUE #( tab[ 1 ] DEFAULT VALUE #( tab[ 2 ] OPTIONAL ) ).",
    "DATA(z) = VALUE #( tab[ 1 ] DEFAULT CORRESPONDING #( deep ) ).",
    "DATA(z) = VALUE #( tab[ 1 ] DEFAULT <any> ).\nz-c = c2.",
    "DATA(z) = VALUE #( tab[ 1 ]-s DEFAULT deep2 ).\nz-a = 1.",
    "DATA(z) = VALUE #( tab[ 1 ]-s DEFAULT CONV #( deep2 ) ).",
    "DATA(z) = VALUE #( tab[ 1 ]-f DEFAULT c2 ).\nz-a = c2.",
    "DATA(z) = VALUE #( tab[ 1 ]-f DEFAULT str ).\nz-a = c2.",
    "DATA(z) = VALUE #( tab[ 1 ]-f DEFAULT int ).\nz-a = c2.",
    "DATA(z) = VALUE #( tab[ 1 ]-f DEFAULT date ).",
    // tables
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT it ).",
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT st ).\nAPPEND 1 TO z.",
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT sorted ).\nAPPEND 1 TO z.",
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT hd[] ).",
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT <tab> ).",
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT lcl=>gt( ) ).",
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT VALUE #( ( 1 ) ) ).",
    // references
    "DATA(z) = VALUE #( tab[ 1 ]-base DEFAULT NEW #( ) ).",
    "DATA(z) = VALUE #( tab[ 1 ]-base DEFAULT NEW lcl_sub( ) ).",
    "DATA(z) = VALUE #( tab[ 1 ]-sub DEFAULT CAST #( base ) ).",
    "DATA(z) = VALUE #( tab[ 1 ]-ri DEFAULT ri ).",
    "DATA(z) = VALUE #( tab[ 1 ]-ri DEFAULT REF #( int ) ).",
    "DATA(z) = VALUE #( tab[ 1 ]-ri DEFAULT NEW #( 5 ) ).",
    "DATA(z) = VALUE #( rdt[ 1 ] DEFAULT ri ).",
    "DATA(z) = VALUE #( u[ 1 ] DEFAULT str ).",
    // the target gives the type
    "c20 = VALUE #( tab[ 1 ]-c DEFAULT str ).",
    "int = VALUE #( tab[ 1 ]-str DEFAULT 1 ).",
    "int = VALUE #( tab[ 1 ]-f DEFAULT 1 ).",
    "c2 = VALUE #( tab[ 1 ]-f DEFAULT flat ).",
    "deep2 = VALUE #( tab[ 1 ]-s DEFAULT deep ).",
    "deep2 = VALUE #( tab[ 1 ]-s DEFAULT VALUE #( u = 1 ) ).",
    "st = VALUE #( tab[ 1 ]-t DEFAULT VALUE #( ( str ) ) ).",
    "sorted = VALUE #( tab[ 1 ]-t DEFAULT it ).",
    "base = VALUE #( tab[ 1 ]-sub DEFAULT base ).",
    "base = VALUE #( tab[ 1 ]-sub DEFAULT NEW #( ) ).",
    "top = VALUE #( tab[ 1 ]-sub DEFAULT top ).",
    "obj = VALUE #( tab[ 1 ]-base DEFAULT obj ).",
    "rd = VALUE #( tab[ 1 ]-ri DEFAULT ri ).",
    "<any> = VALUE #( tab[ 1 ]-c DEFAULT str ).",
    "<any> = VALUE #( tab[ 1 ]-t DEFAULT VALUE #( ( 1 ) ) ).",
    "void = VALUE #( tab[ 1 ]-c DEFAULT base ).",
    "APPEND VALUE #( tab[ 1 ]-t DEFAULT st ) TO nested.",
    "APPEND VALUE #( tab[ 1 ]-i DEFAULT str ) TO it.",
    "it = VALUE #( ( VALUE #( tab[ 1 ]-i DEFAULT c2 ) ) ).",
    "deep = VALUE #( a = VALUE #( tab[ 1 ]-i DEFAULT c2 ) ).",
    "int = CONV #( VALUE #( tab[ 1 ]-i DEFAULT str ) ).",
    "lcl=>t_c10( VALUE #( tab[ 1 ]-i DEFAULT str ) ).",
    "lcl=>t_base( VALUE #( tab[ 1 ]-sub DEFAULT base ) ).",
    "lcl=>t_any( VALUE #( tab[ 1 ]-c DEFAULT str ) ).",
    "lcl=>t_any( VALUE #( tab[ 1 ]-s DEFAULT VALUE #( a = 1 ) ) ).",
    "lcl=>t_clike( VALUE #( tab[ 1 ]-c DEFAULT 1 ) ).",
    "lcl=>t_table( VALUE #( tab[ 1 ]-t DEFAULT st ) ).",
    "WRITE VALUE #( tab[ 1 ]-c DEFAULT int ).",
    "str = |{ VALUE #( tab[ 1 ]-c DEFAULT int ) }|.",
    "IF int = VALUE #( tab[ 1 ]-i DEFAULT 'a' ).\nENDIF.",
    // a down cast of the result, not of the default
    "sub ?= VALUE #( tab[ 1 ]-base DEFAULT base ).",
    "sub ?= VALUE #( tab[ 1 ]-base DEFAULT sub ).",
    "sub ?= VALUE #( tab[ 1 ]-base DEFAULT NEW #( ) ).",
    "ri ?= VALUE #( rdt[ 1 ] DEFAULT rd ).",
    // no DEFAULT, rows and BASE
    "it = VALUE #( BASE it ( 1 ) ).",
    "DATA(z) = VALUE #( BASE it ( 1 ) ).\nAPPEND 1 TO z.",
    "deep = VALUE #( BASE deep a = 1 ).",
    "deep = VALUE #( LET l = 1 IN a = l ).",
    "lcl=>t_table( VALUE ty_it( FOR i = 1 UNTIL i > 2 ( i ) ) ).",
  ];
  for (const statement of valid) {
    it("ok, " + statement.replace("\n", " "), () => {
      expect(findings(statement).join()).to.equal("");
    });
  }

  const wrongDefault = [
    "DATA(z) = VALUE #( tab[ 1 ]-c DEFAULT deep ).",
    "DATA(z) = VALUE #( tab[ 1 ]-c DEFAULT it ).",
    "DATA(z) = VALUE #( tab[ 1 ]-c DEFAULT base ).",
    "DATA(z) = VALUE #( tab[ 1 ]-i DEFAULT mixed ).",
    "DATA(z) = VALUE #( tab[ 1 ]-str DEFAULT deep ).",
    "DATA(z) = VALUE #( tab[ 1 ]-i DEFAULT base ).",
    "DATA(z) = VALUE #( tab[ 1 ] DEFAULT deep ).",
    "DATA(z) = VALUE #( tab[ 1 ]-s DEFAULT int ).",
    "DATA(z) = VALUE #( tab[ 1 ]-s DEFAULT 'a' ).",
    "DATA(z) = VALUE #( tab[ 1 ]-s DEFAULT flat ).",
    "DATA(z) = VALUE #( tab[ 1 ]-s DEFAULT lcl=>gt( ) ).",
    "DATA(z) = VALUE #( tab[ 1 ]-f DEFAULT mixed ).",
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT int ).",
    "DATA(z) = VALUE #( tab[ 1 ]-t DEFAULT deep ).",
    "DATA(z) = VALUE #( tab[ 1 ]-base DEFAULT int ).",
    "DATA(z) = VALUE #( tab[ 1 ]-base DEFAULT ri ).",
    "DATA(z) = VALUE #( tab[ 1 ]-sub DEFAULT base ).",
    "DATA(z) = VALUE #( tab[ 1 ]-sub DEFAULT NEW lcl_base( ) ).",
    "DATA(z) = VALUE #( u[ 1 ] DEFAULT pack ).",
    "DATA(z) = VALUE i( tab[ 1 ]-i DEFAULT deep ).",
    "DATA(z) = VALUE ty_deep( tab[ 1 ]-s DEFAULT c2 ).",
    "int = VALUE #( tab[ 1 ]-i DEFAULT deep ).",
    "int = VALUE #( tab[ 1 ]-i DEFAULT VALUE #( tab[ 2 ]-i DEFAULT deep ) ).",
    "sub = VALUE #( tab[ 1 ]-sub DEFAULT base ).",
    "sub ?= VALUE #( tab[ 1 ]-base DEFAULT top ).",
    "sub ?= VALUE #( tab[ 1 ]-sub DEFAULT base ).",
    "<any> = VALUE #( tab[ 1 ]-c DEFAULT deep ).",
    "deep = VALUE #( a = VALUE #( tab[ 1 ]-i DEFAULT base ) ).",
    "lcl=>t_c10( VALUE #( tab[ 1 ]-c DEFAULT deep ) ).",
    "lcl=>t_any( VALUE #( tab[ 1 ]-c DEFAULT deep ) ).",
    "str = |{ VALUE #( tab[ 1 ]-c DEFAULT deep ) }|.",
  ];
  for (const statement of wrongDefault) {
    it("the default cannot be converted, " + statement, () => {
      expect(findings(statement)).to.deep.equal([MESSAGE]);
    });
  }

  const errors: {[statement: string]: string} = {
    "DATA(z) = VALUE #( tab[ 1 ]-c DEFAULT c2 ).\nlcl=>t_c2( z ).": "not compatible",
    "DATA(z) = VALUE #( tab[ 1 ]-c DEFAULT nope ).": "\"nope\" not found",
    "DATA(z) = VALUE #( tab[ 1 ]-nope DEFAULT c2 ).": "nope",
    "deep2 = VALUE #( tab[ 1 ]-s DEFAULT VALUE #( a = 1 ) ).": "does not exist",
  };
  for (const statement of Object.keys(errors)) {
    it("error, " + statement.replace("\n", " "), () => {
      expect(findings(statement).join()).to.contain(errors[statement]);
    });
  }

  it("the operands of the table expression and of the default are read", () => {
    const names: string[] = [];
    for (const s of scopes("DATA(z) = VALUE #( tab[ int ]-c DEFAULT str ).")) {
      for (const r of s.getData().references) {
        if (r.referenceType === ReferenceType.DataReadReference && r.resolved) {
          names.push(r.resolved.getName().toLowerCase());
        }
      }
    }
    expect(names).to.include.members(["tab", "int", "str"]);
  });

});
