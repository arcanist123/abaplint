import {expect} from "chai";
import {check, inferredTypes} from "./_generic_parameter";
import {runProgram} from "./syntax";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

const declarations = `
DATA i TYPE i.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA c TYPE c LENGTH 4.
DATA s TYPE string.
`;

function typeOf(code: string, name: string): string | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable(name)?.getType().toABAP();
}

describe("syntax.ts, EXACT # without a target type", () => {
  const types: {code: string, type: string}[] = [
    {code: `EXACT #( p )`, type: "p LENGTH 8 DECIMALS 2"},
    {code: `EXACT #( c )`, type: "c LENGTH 4"},
    {code: `EXACT #( i ) + 1`, type: "i"},
  ];

  for (const t of types) {
    it(`DATA(y) = ${t.code} is ${t.type}`, () => {
      const code = `DATA(y) = ${t.code}.`;
      expect(runProgram(declarations + code).length).to.equal(0);
      expect(typeOf(code, "y")).to.equal(t.type);
    });
  }

  const valid = [
    `i = i + EXACT #( p ).`,
    `IF EXACT #( p ) = 1. ENDIF.`,
    `IF i = EXACT #( p ). ENDIF.`,
    `s = |{ EXACT #( p ) }|.`,
    `s = s && EXACT #( c ).`,
    `CASE EXACT #( i ). WHEN 1. ENDCASE.`,
    `i = abs( EXACT #( p ) ).`,
    `i = strlen( EXACT #( c ) ).`,
    `i = EXACT #( LET h = '5' IN h ).`,
    `i = EXACT i( LET k = 5 IN k ).`,
  ];

  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(runProgram(declarations + code).length).to.equal(0);
    });
  }

  it("error, unknown argument", () => {
    const issues = runProgram(declarations + `i = i + EXACT #( nonexisting ).`);
    expect(issues[0]?.getMessage()).to.contain(`"nonexisting" not found`);
  });

  it("error, LET variable used outside of EXACT", () => {
    const issues = runProgram(declarations + `i = EXACT i( LET k = 5 IN k ) + k.`);
    expect(issues[0]?.getMessage()).to.contain(`"k" not found`);
  });
});

describe("syntax.ts, EXACT # without a target type, calculations", () => {
  // the type of x, and the types of each #
  const types: {[expression: string]: string[]} = {
    "EXACT #( i + 1 )": ["decfloat34"],
    "EXACT #( 3 * ( 1 / 3 ) )": ["decfloat34"],
    "EXACT #( - i )": ["decfloat34"],
    "EXACT #( abs( i ) )": ["decfloat34"],
    "EXACT #( p5 + 1 )": ["decfloat34"],
    "EXACT #( LET k = 1 IN i + k )": ["decfloat34"],
    "EXACT #( EXACT #( i + 1 ) )": ["decfloat34", "decfloat34"],
    "EXACT #( i + 1 ) + 1": ["decfloat34"],
    "i + EXACT #( i + 1 )": ["decfloat34"],
    "REDUCE #( INIT z = EXACT #( i + 1 ) FOR w IN itab NEXT z = z + w )": ["decfloat34", "decfloat34"],
    "COND #( WHEN i = 1 THEN EXACT #( i + 1 ) )": ["decfloat34", "decfloat34"],
    "COND #( LET y = EXACT #( i + 1 ) IN WHEN i = 1 THEN y )": ["decfloat34", "decfloat34"],
    // no calculation, the type of the operand
    "EXACT #( i )": ["int4"],
    "EXACT #( p5 )": ["p5/2"],
    "EXACT #( c4 )": ["c4"],
    "EXACT #( s(i) )": ["string"],
    "EXACT #( mix )": ["struct"],
    "EXACT #( itab )": ["table"],
    "EXACT #( head )": ["int4"],
    "EXACT #( `a` && s )": ["string"],
    "EXACT #( x2 BIT-OR x2 )": ["xstring"],
    "EXACT #( xsdbool( i = 1 ) )": ["string"],
  };
  const parameter: {[type: string]: string} = {
    decfloat34: "decfloat34", int4: "i", "p5/2": "p5", c4: "c4", string: "string", xstring: "xstring",
  };

  for (const expression of Object.keys(types)) {
    for (const keyword of ["DATA", "FINAL"]) {
      it(`${keyword}(x) = ${expression} is ${types[expression][0]}`, () => {
        const code = `${keyword}(x) = ${expression}.`;
        expect(check(code)).to.deep.equal([]);
        expect(inferredTypes(code)).to.deep.equal(types[expression]);
      });
    }
    const type = parameter[types[expression][0]];
    if (type !== undefined) {
      it(`${expression}, the variable has the type ${type}`, () => {
        const pass = (formal: string): string[] => check(`DATA(x) = ${expression}. `
          + `DATA v TYPE ${formal}. DATA r TYPE REF TO ${formal}. r = REF #( x ).`);
        expect(pass(type === "c4" ? "c3" : type).length).to.equal(type === "c4" ? 1 : 0);
        expect(pass(type === "i" ? "string" : "i").length).to.equal(1);
      });
    }
  }

  // a known type of the target stays the type of #
  const targets: {[code: string]: string[]} = {
    "i = EXACT #( i + 1 ).": ["int4"],
    "DATA(x) = CONV i( EXACT #( i + 1 ) ).": ["int4"],
    "DATA(x) = COND i( WHEN i = 1 THEN EXACT #( i + 1 ) ).": ["int4"],
    "DO EXACT #( i + 1 ) TIMES. ENDDO.": ["int4"],
  };
  for (const code of Object.keys(targets)) {
    it(`target type, ${code}`, () => {
      expect(check(code)).to.deep.equal([]);
      expect(inferredTypes(code)).to.deep.equal(targets[code]);
    });
  }

  it("error, type f in a calculation", () => {
    expect(check("DATA(x) = EXACT #( f + 1 ).").join()).to.contain("type f cannot be used in a lossless calculation");
  });
});
