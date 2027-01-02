import {expect} from "chai";
import {runProgram} from "./syntax";
import {getStatements} from "../_utils";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {Release} from "../../../src/version";

describe("syntax.ts, WITH ASSOCIATIONS", () => {
  const join = "JOIN TO ONE scarr AS _s ON +c~carrid = _s~carrid";
  const define = (list: string, query = "SELECT carrid FROM +c INTO TABLE @DATA(tab).") =>
    `WITH +c AS ( SELECT carrid, connid FROM spfli ) WITH ASSOCIATIONS ( ${list} ) ${query}`;

  const run = (statement: string) => {
    const code = `
TYPES ty_code TYPE c LENGTH 3.
DATA code TYPE ty_code.
DATA name TYPE string.
DATA names TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA: BEGIN OF struct,
        comp TYPE ty_code,
      END OF struct.
${statement}`;
    expect(getStatements(code, Release.Newest).filter(s => s.get() instanceof Unknown).length).to.equal(0);
    return runProgram(code).map(i => i.getMessage());
  };

  const fine = [
    define(join),
    define("JOIN TO MANY +c AS _s ON +c~carrid = _s~connid"),
    define(join + " AND currcode = 'EUR'"),
    define(join, "SELECT \\_s-carrname FROM +c INTO TABLE @DATA(tab)."),
    define(join, "SELECT carrid, \\_s-carrname AS name FROM +c INTO TABLE @DATA(tab)."),
    define(join, "SELECT * FROM +c\\_s AS x INTO TABLE @DATA(tab)."),
    define(join, "SELECT carrname FROM +c\\_s AS x INTO TABLE @DATA(tab)."),
    define(join, "SELECT carrid FROM +c INTO @DATA(row). ENDWITH."),
    define(join, ", +d AS ( SELECT carrname FROM +c\\_s AS x ) SELECT * FROM +d INTO TABLE @DATA(tab)."),
  ];
  for (const statement of fine) {
    it("fine: " + statement, () => {
      expect(run(statement)).to.deep.equal([]);
    });
  }

  it("a column through the association is not typed as a column of the common table expression", () => {
    const issues = run(define(join, "SELECT * FROM +c\\_s AS x INTO TABLE @DATA(tab).")
      + "\nLOOP AT tab INTO DATA(row).\n  WRITE row-carrname.\nENDLOOP.");
    expect(issues).to.deep.equal([]);
  });

  const positions = [
    define(join + " AND _s~currcode = @$NAME"),
    define(join + " AND _s~currcode = @( $NAME )"),
    define(join + " AND ( _s~currcode IN ( @$NAME, 'EUR' ) OR _s~carrname = concat( _s~currcode, @$NAME2 ) )"),
    define(join + " AND _s~currcode = @$NAME", "SELECT carrid FROM +c INTO @DATA(row). ENDWITH."),
    define(join + " AND _s~currcode = @$NAME", ", +d AS ( SELECT carrid FROM +c ) SELECT * FROM +d INTO TABLE @DATA(tab)."),
    define(join + ", JOIN TO MANY sflight AS _f ON +c~connid = _f~connid AND _f~currency = @$NAME"),
    define("\\_x[ carrid = @$NAME ] AS _y"),
    "WITH +c AS ( SELECT * FROM ztab AS t ) WITH HIERARCHY t WITH ASSOCIATIONS ( \\_x[ carrid = @$NAME ] ) "
      + "SELECT * FROM +c INTO TABLE @DATA(tab).",
    "WITH +c AS ( SELECT carrid FROM spfli ) WITH ASSOCIATIONS ($NAME) SELECT carrid FROM scarr INTO TABLE @DATA(tab).",
  ];
  for (const position of positions) {
    const using = (name: string) => run(position.replace("$NAME2", "code").replace("$NAME", name));

    it("known: " + position, () => {
      expect(using("code")).to.deep.equal([]);
    });

    it("unknown: " + position, () => {
      expect(using("nope")).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

  it("component of a structure", () => {
    expect(run(define(join + " AND _s~currcode = @struct-comp"))).to.deep.equal([]);
    expect(run(define(join + " AND _s~currcode = @struct-nope")).length).to.equal(1);
  });

  it("the syntax in a table", () => {
    expect(run("WITH +c AS ( SELECT carrid FROM spfli ) WITH ASSOCIATIONS (names) SELECT (name) FROM (name) INTO TABLE @names."))
      .to.deep.equal([]);
  });
});
