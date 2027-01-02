import {expect} from "chai";
import {Config, Registry, MemoryFile} from "../../../src";

const WITH = "WITH FURTHER SECONDARY KEYS";
const WITHOUT = "WITHOUT FURTHER SECONDARY KEYS";
const K = "WITH NON-UNIQUE SORTED KEY k COMPONENTS b";
const L = "WITH UNIQUE HASHED KEY l COMPONENTS a";

const types = `TYPES: BEGIN OF ty,
         a TYPE i,
         b TYPE i,
       END OF ty.
DATA wa TYPE ty.`;

// with parser errors, so a statement that does not parse is not overlooked
function run(code: string): string[] {
  const config = Config.getDefault().get();
  config.rules = {"check_syntax": true, "parser_error": true, "unknown_types": true};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile("zfoobar.prog.abap", `REPORT zfoobar.\n${types}\n${code}\n`));
  return reg.parse().findIssues().map(i => i.getMessage());
}

const perform = (actual: string, formal: string) => run(`
TYPES actual TYPE ${actual}.
TYPES formal TYPE ${formal}.
FORM caller USING p TYPE actual.
  PERFORM foo USING p.
ENDFORM.
FORM foo USING p TYPE formal.
ENDFORM.`);

const method = (kind: string, call: string, actual: string, formal: string) => run(`
TYPES actual TYPE ${actual}.
TYPES formal TYPE ${formal}.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo ${kind} p TYPE formal.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.
DATA d TYPE actual.
START-OF-SELECTION.
  lcl=>foo( ${call} ).`);

const standard = "STANDARD TABLE OF ty";
const empty = `${standard} WITH EMPTY KEY`;
const sorted = "SORTED TABLE OF ty";

describe("syntax, FURTHER SECONDARY KEYS", () => {

  for (const addition of [WITH, WITHOUT]) {
    it(`valid in TYPES, ${addition}`, () => {
      for (const type of [
        `TYPE STANDARD TABLE OF ty ${addition}`,
        `TYPE SORTED TABLE OF ty ${addition}`,
        `TYPE HASHED TABLE OF ty ${addition}`,
        `TYPE INDEX TABLE OF ty ${addition}`,
        `TYPE ANY TABLE OF ty ${addition}`,
        `TYPE TABLE OF ty ${addition}`,
        `TYPE STANDARD TABLE OF REF TO ty ${addition}`,
        `LIKE STANDARD TABLE OF wa ${addition}`,
        `LIKE TABLE OF REF TO wa ${addition}`,
        `TYPE ${standard} WITH KEY a ${addition}`,
        `TYPE ${standard} WITH DEFAULT KEY ${addition}`,
        `TYPE ${standard} ${K} ${addition}`,
        `TYPE ${empty} ${K} ${L} ${addition}`,
        `TYPE ${standard} INITIAL SIZE 5 ${addition}`,
        `TYPE ${standard} ${addition} INITIAL SIZE 5`,
        `TYPE ${standard} WITH KEY a ${addition} INITIAL SIZE 5`,
        `TYPE ${standard} INITIAL SIZE 5 WITH KEY a ${K} ${addition}`,
      ]) {
        expect(run(`TYPES foo ${type}.`), type).to.deep.equal([]);
      }
    });

    it(`the addition is the last of the keys, ${addition}`, () => {
      for (const type of [
        `${standard} ${addition} WITH KEY a`,
        `${standard} ${addition} ${K}`,
        `${standard} WITH KEY a ${addition} ${K}`,
        `${standard} ${addition} ${addition}`,
        `${standard} WITH KEY a ${addition} ${addition}`,
        `${standard} WITH KEY a INITIAL SIZE 5 ${addition}`,
        `STANDARD TABLE ${addition}`,
        `RANGE OF i ${addition}`,
      ]) {
        expect(run(`TYPES foo TYPE ${type}.`), type).to.not.deep.equal([]);
      }
    });

    it(`only for TYPES, ${addition}`, () => {
      for (const type of [`TYPE ${standard}`, `TYPE ${empty}`, `TYPE ${empty} ${K}`, "LIKE STANDARD TABLE OF wa"]) {
        const code = `${type} ${addition}`;
        const message = (statement: string) => [`FURTHER SECONDARY KEYS is not possible in ${statement}`];
        expect(run(`DATA foo ${code}.`), code).to.deep.equal(message("DATA"));
        expect(run(`DATA: BEGIN OF foo, bar ${code}, END OF foo.`), code).to.deep.equal(message("DATA"));
        expect(run(`CONSTANTS foo ${code} VALUE IS INITIAL.`), code).to.deep.equal(message("CONSTANTS"));
        expect(run(`FIELD-SYMBOLS <foo> ${code}.`), code).to.deep.equal(message("FIELD-SYMBOLS"));
        expect(run(`FORM foo.\n  STATICS bar ${code}.\nENDFORM.`), code).to.deep.equal(message("STATICS"));
        expect(run(`CLASS lcl DEFINITION.\n  PUBLIC SECTION.\n    CLASS-DATA bar ${code}.\nENDCLASS.`), code)
          .to.deep.equal(message("CLASS-DATA"));
      }
    });
  }

  it("without the key a standard table type is generic, DATA gets the standard key", () => {
    expect(run(`
TYPES open TYPE ${standard} ${WITH}.
TYPES closed TYPE ${empty} ${K} ${WITHOUT}.
DATA d1 TYPE open.
DATA d2 TYPE closed.
DATA row LIKE LINE OF d1.
FIELD-SYMBOLS <tab> TYPE open.
LOOP AT d2 INTO row USING KEY k.
ENDLOOP.`)).to.deep.equal([]);
  });

  it("a sorted table type without a key stays generic", () => {
    expect(run(`TYPES foo TYPE ${sorted} ${WITHOUT}.\nDATA d TYPE foo.`)).to.deep.equal(["DATA definition cannot be generic, d"]);
  });

  it("a listed key can be used, any other not", () => {
    const loop = (type: string) => run(`
TYPES foo TYPE ${type}.
FORM bar USING p TYPE foo.
  LOOP AT p INTO wa USING KEY k WHERE b = 1.
  ENDLOOP.
ENDFORM.`);
    expect(loop(`${standard} ${K} ${WITH}`)).to.deep.equal([]);
    expect(loop(`${empty} ${K} ${WITHOUT}`)).to.deep.equal([]);
    expect(loop(`${standard} ${WITH}`).length).to.equal(1);
    expect(loop(`${standard} ${L} ${WITH}`).length).to.equal(1);
  });

  const valid: [string, string][] = [
    // more keys in the actual parameter
    [`${empty} ${K}`, `${standard} ${WITH}`],
    [`${empty} ${K}`, `${empty} ${WITH}`],
    [`${empty} ${K} ${L}`, `${empty} ${K} ${WITH}`],
    [`${sorted} WITH UNIQUE KEY a ${K}`, `${sorted} WITH UNIQUE KEY a ${WITH}`],
    // the same keys
    [empty, `${standard} ${WITHOUT}`],
    [empty, `${empty} ${WITHOUT}`],
    [`${empty} ${K}`, `${standard} ${K} ${WITHOUT}`],
    [`${empty} ${L} ${K}`, `${empty} ${K} ${L} ${WITHOUT}`],
    [`${standard} WITH KEY a ${K}`, `ANY TABLE OF ty ${K} ${WITHOUT}`],
  ];

  const invalid: [string, string][] = [
    // more keys in the actual parameter
    [`${empty} ${K}`, `${standard} ${WITHOUT}`],
    [`${empty} ${K}`, `${empty} ${WITHOUT}`],
    [`${empty} ${K} ${L}`, `${standard} ${K} ${WITHOUT}`],
    [`${sorted} WITH UNIQUE KEY a ${K}`, `${sorted} ${WITHOUT}`],
    [`${standard} WITH KEY a ${K}`, `INDEX TABLE OF ty ${WITHOUT}`],
    // a key is missing or another one
    [`${empty} ${WITHOUT}`, `${standard} ${K} ${WITH}`],
    [empty, `${empty} ${K} ${WITH}`],
    [`${empty} ${L}`, `${empty} ${K} ${WITHOUT}`],
    [`${empty} WITH NON-UNIQUE SORTED KEY k COMPONENTS a`, `${empty} ${K} ${WITH}`],
  ];

  it("PERFORM, valid", () => {
    for (const [actual, formal] of valid) {
      expect(perform(actual, formal), `${actual} to ${formal}`).to.deep.equal([]);
    }
  });

  it("PERFORM, invalid", () => {
    for (const [actual, formal] of invalid) {
      expect(perform(actual, formal), `${actual} to ${formal}`).to.deep.equal(["PERFORM parameter type not compatible, p"]);
    }
  });

  it("PERFORM, the actual parameter can have more keys than its type lists", () => {
    for (const actual of [
      standard,
      `${standard} ${WITH}`,
      `${empty} ${WITH}`,
    ]) {
      expect(perform(actual, `${standard} ${K} ${WITHOUT}`), actual).to.deep.equal([]);
      expect(perform(actual, `${empty} ${K} ${WITH}`), actual).to.deep.equal([]);
    }
    expect(perform(`${sorted} WITH KEY a`, `${sorted} ${K} ${WITHOUT}`)).to.deep.equal([]);
    expect(perform(`${standard} ${WITHOUT}`, `${standard} ${K}`)).to.deep.equal(["PERFORM parameter type not compatible, p"]);
  });

  it("methods", () => {
    for (const [actual, formal] of valid) {
      expect(method("IMPORTING", "d", actual, formal), `${actual} to ${formal}`).to.deep.equal([]);
      expect(method("EXPORTING", "IMPORTING p = d", actual, formal), `${actual} to ${formal}`).to.deep.equal([]);
      expect(method("CHANGING", "CHANGING p = d", actual, formal), `${actual} to ${formal}`).to.deep.equal([]);
    }
    for (const [actual, formal] of invalid) {
      expect(method("IMPORTING", "d", actual, formal).length, `${actual} to ${formal}`).to.equal(1);
    }
    for (const [kind, call] of [["EXPORTING", "IMPORTING p = d"], ["CHANGING", "CHANGING p = d"]]) {
      expect(method(kind, call, `${empty} ${K}`, `${empty} ${WITHOUT}`), kind).to.deep.equal(
        ["Method parameter type not compatible, P"]);
    }
  });

  it("the keys do not matter for an assignment", () => {
    expect(run(`
TYPES foo TYPE ${empty} ${K} ${WITHOUT}.
DATA d1 TYPE foo.
DATA d2 TYPE ${empty} ${L}.
d1 = d2.
d2 = d1.`)).to.deep.equal([]);
  });

});
