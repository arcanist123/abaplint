import {expect} from "chai";
import {getStatements} from "./_utils";
import {Release} from "../../src/version";
import * as Expressions from "../../src/abap/2_statements/expressions";
import {Unknown} from "../../src/abap/2_statements/statements/_statement";

const chains = [
  "ref->*",
  "ref->*-c",
  "ref->*-s-c",
  "ref->*->c",
  "ref->*->*-c",
  "ref->c(1)",
  "ref->*-c(1)",
  "ref->*-c+1(1)",
  "me->attr->*",
  "me->attr->*-c",
  "me->struc-c(1)",
  "lcl=>ref->*",
  "lcl=>ref->*-c",
  "lcl=>const+1(1)",
  "<fs>->*",
  "<fs>->*-c",
  "<fs>-c(1)",
  "<fs>+1(1)",
  "c(1)",
  "c+1",
  "c+1(1)",
  "c(*)",
  "c+1(*)",
  "c+off(len)",
  "c+lcl=>off(lcl=>len)",
  "sy-uname(3)",
  "struc-c(1)",
  "struc-s-c+1(1)",
];

// "$" is the host variable without the "@"
const lists: string[][] = [
  ["@$ AS u"],
  ["@$"],
  ["f", "@$ AS u"],
  ["@$ AS u", "f"],
  ["f", "@$ AS u", "n"],
  ["f", "@$", "n"],
  ["@$ AS u", "@$ AS v"],
  ["f", "@( $ ) AS u"],
  ["f", "( @$ ) AS u"],
  ["f", "- @$ AS u"],
  ["f", "n + @$ AS u"],
  ["f", "n - @$ AS u"],
  ["f", "n * @$ AS u"],
  ["f", "n / @$ AS u"],
  ["f", "f && @$ AS u"],
  ["f", "@$ + n AS u"],
  ["f", "@$ - n AS u"],
  ["f", "@$ -n AS u"],
  ["f", "@$ - 1 AS u"],
  ["f", "@$ * 2 AS u"],
  ["f", "@$ / 2 AS u"],
  ["f", "@$ && f AS u"],
  ["f", "@$ - @$ - @$ AS u"],
  ["f", "( @$ + 1 ) * 2 AS u"],
  ["f", "coalesce( f, @$ ) AS u"],
  ["f", "CASE @$ WHEN @$ THEN @$ ELSE @$ END AS u"],
  ["f", "CASE f WHEN 'A' THEN 1 WHEN @$ THEN 2 END AS u"],
];

const positions = [
  "SELECT $LIST FROM ztab INTO TABLE @tab.",
  "SELECT $LIST INTO TABLE @tab FROM ztab.",
  "SELECT $LIST UP TO 1 ROWS FROM ztab INTO TABLE @tab.",
  "SELECT DISTINCT $LIST FROM ztab INTO TABLE @tab.",
  "SELECT FROM ztab FIELDS $LIST INTO TABLE @tab.",
  "SELECT FROM ztab FIELDS $LIST WHERE n = 1 INTO TABLE @tab.",
  "SELECT SINGLE $LIST FROM ztab INTO @row.",
  "SELECT * FROM ztab UNION SELECT $LIST FROM ztab INTO TABLE @tab.",
  "SELECT * FROM ztab WHERE EXISTS ( SELECT $LIST FROM ztab ) INTO TABLE @tab.",
  "WITH +c AS ( SELECT $LIST FROM ztab ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT FROM ztab FIELDS $LIST ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT * FROM ztab ) SELECT $LIST FROM +c INTO TABLE @tab.",
  "INSERT ztab FROM ( SELECT $LIST FROM ztab ).",
];

const loops = [
  "SELECT $LIST FROM ztab INTO @row. ENDSELECT.",
  "SELECT FROM ztab FIELDS $LIST INTO @row. ENDSELECT.",
];

const listTypes = [Expressions.SQLFieldList, Expressions.SQLFieldListLoop, Expressions.SQLFieldListLoopGreedy];

/** the fields of the only list that is not "*" */
function fieldsOf(abap: string): string[] {
  const [statement] = getStatements(abap, Release.v816);
  expect(statement.get(), abap).to.not.be.instanceof(Unknown);
  const [list] = statement.findAllExpressionsMulti(listTypes).filter(l => l.concatTokens() !== "*");
  return list.findAllExpressions(Expressions.SQLField).map(f => f.concatTokens());
}

describe("SELECT list, host variables with a dereferencing or an offset and length", () => {
  for (const position of positions) {
    it(position, () => {
      for (const chain of chains) {
        for (const list of lists.map(l => l.map(f => f.replace(/\$/g, () => chain)))) {
          expect(fieldsOf(position.replace("$LIST", () => list.join(", ")))).to.deep.equal(list);
        }
      }
    });
  }

  for (const position of loops) {
    it(position, () => {
      for (const chain of chains) {
        for (const list of lists.map(l => l.map(f => f.replace(/\$/g, () => chain)))) {
          const abap = position.replace("$LIST", () => list.join(", "));
          for (const statement of getStatements(abap, Release.v816)) {
            expect(statement.get(), abap).to.not.be.instanceof(Unknown);
          }
        }
      }
    });
  }

  it("the node of the host variable", () => {
    const find = (chain: string, type: new () => Expressions.SQLHostChain | Expressions.SimpleFieldChain2) =>
      getStatements(`SELECT f, n - @${chain} AS u FROM ztab INTO TABLE @tab.`, Release.v816)[0]
        .findFirstExpression(Expressions.SQLFieldList)?.findAllExpressions(type).map(c => c.concatTokens());
    for (const chain of ["ref->*-n", "ref->*", "struc-c+1(1)"]) {
      expect(find(chain, Expressions.SQLHostChain)).to.deep.equal([chain]);
    }
    for (const chain of ["n", "sy-tabix", "ref->n", "lcl=>const", "me->struc-n"]) {
      expect(find(chain, Expressions.SQLHostChain)).to.deep.equal([]);
      expect(find(chain, Expressions.SimpleFieldChain2)).to.deep.equal([chain]);
    }
  });

  const invalid = [
    "@tab[ 1 ]-c",
    "@tab[ 1 ]",
    "@ref->*[ 1 ]-c",
    "@tab[]",
    "@ref->*-('C')",
    "@ref->('C')",
    "@struc-('C')",
    "@c( 1 )",
    "@c (1)",
    "@c+1 (1)",
    "@c(1)(1)",
    "@c(1)-n",
  ];
  for (const field of invalid) {
    it("not possible: " + field, () => {
      const [statement] = getStatements(`SELECT f, ${field} AS u FROM ztab INTO TABLE @tab.`, Release.v816);
      expect(statement.get()).to.be.instanceof(Unknown);
    });
  }
});
