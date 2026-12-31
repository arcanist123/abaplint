import {expect} from "chai";
import {getStatements, statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {Release} from "../../../src/version";

const main = "SELECT carrid FROM +c INTO TABLE @DATA(tab).";
const define = (list: string, query = main) => `WITH +c AS ( SELECT carrid, connid FROM spfli )
  WITH ASSOCIATIONS ( ${list} ) ${query}`;
const on = "ON +c~carrid = _s~carrid";
const join = "JOIN TO ONE scarr AS _s " + on;

const cardinalities = ["TO ONE", "TO MANY", "ONE TO ONE", "ONE TO MANY", "ONE TO EXACT ONE",
  "EXACT ONE TO ONE", "EXACT ONE TO MANY", "EXACT ONE TO EXACT ONE", "MANY TO ONE", "MANY TO MANY", "MANY TO EXACT ONE"];

const conditions = [
  "_s~carrid = +c~carrid",
  "+c~carrid = _s~carrid AND +c~connid = _s~connid",
  "( +c~carrid = _s~carrid OR NOT +c~connid = _s~connid ) AND _s~price > 5",
  "+c~carrid = _s~carrid AND _s~currcode = @code",
  "+c~carrid = _s~carrid AND _s~currcode = @( code )",
  "+c~carrid = _s~carrid AND currcode = 'EUR'",
  "+c~carrid = upper( _s~carrid )",
  "upper( +c~carrid ) = _s~carrid",
  "+c~carrid = _s~carrid AND _s~currcode IN ( 'EUR', 'USD' )",
  "+c~carrid = _s~carrid AND _s~currcode BETWEEN 'A' AND 'B'",
  "+c~carrid = _s~carrid AND _s~currcode LIKE 'E%' ESCAPE '#'",
  "+c~carrid = _s~carrid AND _s~currcode IS NOT NULL",
  "+c~carrid = _s~carrid AND _s~carrname = concat( _s~currcode, @code )",
  "CASE WHEN +c~carrid = 'A' THEN 'B' ELSE 'C' END = _s~carrid",
  "_s~price + 1 = 5",
  "1 = 1",
];

statementType([
  ...cardinalities.map(c => define(`JOIN ${c} scarr AS _s ${on}`)),
  ...conditions.map(c => define(`JOIN TO ONE scarr AS _s ON ${c}`)),
  // the target and the name
  define("JOIN TO ONE +c AS _s ON +c~carrid = _s~connid"),
  define("JOIN TO ONE /foo/bar AS _s " + on),
  define("JOIN TO ONE to AS _s " + on),
  define("JOIN TO ONE scarr AS s ON +c~carrid = s~carrid"),
  define("JOIN TO ONE scarr AS _s-x ON +c~carrid = _s-x~carrid"),
  define("JOIN #tag TO ONE scarr AS _s " + on),
  define("join to one scarr as _s on +c~carrid = _s~carrid"),
  // several associations, also together with paths
  define(join + ", JOIN TO MANY sflight AS _f ON +c~connid = _f~connid"),
  define(`\\_x, ${join}`),
  define(`${join}, \\_x`),
  define(`\\_x AS _y, ${join}, spfli~\\_z[ carrid = @code ] AS _z`),
  define(`\\_x AS _y REDIRECTED TO +d VIA scarr, ${join}`),
  // the association in the queries
  define(join, "SELECT \\_s-carrname FROM +c INTO TABLE @DATA(tab)."),
  define(join, "SELECT FROM +c FIELDS carrid WHERE \\_s-carrname = 'A' INTO TABLE @DATA(tab)."),
  define(join, "SELECT carrname FROM +c\\_s AS x INTO TABLE @DATA(tab)."),
  define(join, "SELECT carrname FROM +c\\_s[ MANY TO ONE WHERE carrname = @code ] AS x INTO TABLE @DATA(tab)."),
  define(join, "SELECT x~carrid, y~carrname FROM +c AS x INNER JOIN +c\\_s AS y ON x~carrid = y~carrid INTO TABLE @DATA(tab)."),
  define(join, ", +d AS ( SELECT carrname FROM +c\\_s AS x ) SELECT * FROM +d INTO TABLE @DATA(tab)."),
  define(join, `, +d AS ( SELECT carrid FROM +c ) WITH ASSOCIATIONS ( \\_s AS _z, JOIN TO MANY +c AS _f ON +d~carrid = _f~carrid )
    SELECT \\_z-carrname FROM +d INTO TABLE @DATA(tab).`),
  // the common table expression
  `WITH +c( a, b ) AS ( SELECT carrid, connid FROM spfli ) WITH ASSOCIATIONS ( JOIN TO ONE scarr AS _s ON +c~a = _s~carrid )
    SELECT a FROM +c INTO TABLE @DATA(tab).`,
  `WITH +c AS ( SELECT carrid FROM spfli UNION SELECT carrid FROM scarr ) WITH ASSOCIATIONS ( ${join} ) ${main}`,
  `WITH +c AS ( SELECT id, parent FROM ztree ) WITH ASSOCIATIONS ( JOIN TO MANY +c AS _r ON +c~parent = _r~id )
    SELECT FROM HIERARCHY( SOURCE +c CHILD TO PARENT ASSOCIATION _r START WHERE id = 'A' SIBLINGS ORDER BY id
      MULTIPLE PARENTS ALLOWED ) FIELDS id INTO TABLE @DATA(tab).`,
], "WITH ASSOCIATIONS, JOIN", Statements.With);

statementExpectFail([
  define("JOIN TO EXACT ONE scarr AS _s " + on),
  define("JOIN [0..1] scarr AS _s " + on),
  define("JOIN ONE scarr AS _s " + on),
  define("JOIN TO #tag ONE scarr AS _s " + on),
  define("JOIN LEFT OUTER TO ONE scarr AS _s " + on),
  define("INNER JOIN TO ONE scarr AS _s " + on),
  define("JOIN TO ONE scarr " + on),
  define("JOIN TO ONE scarr _s " + on),
  define("JOIN TO ONE scarr AS _s"),
  define("JOIN TO ONE scarr\\_x AS _s " + on),
  define(join + " JOIN TO MANY sflight AS _f ON +c~connid = _f~connid"),
  define(join + " ORDER BY carrid"),
  define(join).replace("( JOIN", "(JOIN"),
  define(join).replace("_s~carrid )", "_s~carrid)"),
  // the cardinality in the filter of a path has both sides
  define("\\_x[ TO ONE WHERE carrid = 'A' ]"),
  define(join, "SELECT carrname FROM +c\\_s[ TO ONE ] AS x INTO TABLE @DATA(tab)."),
  define(join, "SELECT \\_s[ INNER TO ONE ]-carrname FROM +c INTO TABLE @DATA(tab)."),
], "WITH ASSOCIATIONS, JOIN");

describe("WITH ASSOCIATIONS, tree of JOIN", () => {
  const run = (cardinality: string) => {
    const statement = getStatements(define(`JOIN ${cardinality} scarr AS _s ${on}`), Release.Newest)[0];
    const association = statement.findFirstExpression(Expressions.SQLDefiningNewAssociation)!;
    return association.getChildren().map(c => c.get().constructor.name + " " + c.concatTokens());
  };

  for (const cardinality of ["TO ONE", "TO MANY", "MANY TO ONE"]) {
    it(cardinality, () => {
      expect(run(cardinality)).to.deep.equal([
        "Identifier JOIN",
        "SQLPathJoinType " + cardinality,
        "DatabaseTable scarr",
        "Identifier AS",
        "SQLAsName _s",
        "Identifier ON",
        "SQLCond +c~carrid = _s~carrid",
      ]);
    });
  }
});
