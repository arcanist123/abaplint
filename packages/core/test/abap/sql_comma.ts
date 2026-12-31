import {expect} from "chai";
import {getStatements} from "./_utils";
import {Release} from "../../src/version";
import {Unknown} from "../../src/abap/2_statements/statements/_statement";
import {ExpressionNode, StatementNode, TokenNode} from "../../src/abap/nodes";

function dump(node: StatementNode | ExpressionNode | TokenNode): string {
  const children = node instanceof TokenNode ? [] : node.getChildren();
  const name = node.get().constructor.name;
  return children.length === 0 ? name + ":" + node.getFirstToken().getStr() : name + "(" + children.map(dump).join(" ") + ")";
}

function parse(abap: string): string[] {
  return getStatements(abap, Release.v816).map(s => {
    expect(s.get(), abap).to.not.be.instanceof(Unknown);
    return dump(s);
  });
}

// each list without a blank behind the commas
const lists = [
  "f,@sy-uname AS u",
  "f,@( sy-uname ) AS u",
  "f ,@c AS u",
  "f,@c AS u,n",
  "f,@c AS u,@num AS v",
  "@c AS u,@num AS v,f",
  "f,@ref->*-c AS u,@ref->c AS v",
  "f,@num->* AS u",
  "f,@struc-c AS u,@<fs>-c AS v,@lcl=>const AS w",
  "f,@c(1) AS u,@c+1(1) AS v",
  "f,@num + n AS u,@num - 1 AS v,@c && f AS w",
  "f,- @num AS u",
  "f,- n AS u,-n AS v",
  "f,-1 AS u,+1 AS v",
  "round( d,-2 ) AS u",
  "round( d,+2 ) AS u",
  "round( d ,-2 ) AS u",
  "round( d,@num ) AS u",
  "replace( f,@c,'y' ) AS u,f",
  "replace( f,@c,@c ) AS u,@c AS v",
  "coalesce( f,@( c ) ) AS u",
  "coalesce( f,@ref->*-c,@c(1) ) AS u",
  "coalesce( n,@num + 1,-1 ) AS u",
  "coalesce( n,-1 + m,-2 * m ) AS u",
  "coalesce( n,CASE f WHEN 'A' THEN 1 END,@num ) AS u",
  "coalesce( f,replace( f,@c,@c ),@c ) AS u",
  "concat_with_space( f,@c,1 ) AS u",
  "lpad( f,5,@c ) AS u",
  "dats_add_days( dat,-1 ) AS u",
  "CAST( d AS DEC( 10,@lcl=>const ) ) AS u",
  "string_agg( f,@c ) AS u",
  "MAX( coalesce( n,-1 ) ) AS u",
  "LEAD( n,1,-1 ) OVER( ORDER BY f ) AS u",
];

const positions = [
  "SELECT $LIST FROM ztab INTO TABLE @tab.",
  "SELECT $LIST INTO TABLE @tab FROM ztab.",
  "SELECT DISTINCT $LIST FROM ztab INTO TABLE @tab.",
  "SELECT FROM ztab FIELDS $LIST INTO TABLE @tab.",
  "SELECT SINGLE $LIST FROM ztab INTO @row.",
  "SELECT $LIST FROM ztab INTO @row. ENDSELECT.",
  "SELECT FROM ztab FIELDS $LIST INTO @row. ENDSELECT.",
  "SELECT $LIST FROM ztab UNION SELECT $LIST FROM ztab INTO TABLE @tab.",
  "SELECT * FROM ztab WHERE EXISTS ( SELECT $LIST FROM ztab ) INTO TABLE @tab.",
  "WITH +c AS ( SELECT $LIST FROM ztab ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT FROM ztab FIELDS $LIST ) SELECT * FROM +c INTO TABLE @tab.",
  "WITH +c AS ( SELECT * FROM ztab ) SELECT $LIST FROM +c INTO TABLE @tab.",
  "INSERT ztab FROM ( SELECT $LIST FROM ztab ).",
];

const others = [
  "SELECT f FROM ztab WHERE coalesce( f,@c ) = @c INTO TABLE @tab.",
  "SELECT f FROM ztab WHERE round( d,-2 ) = 1 INTO TABLE @tab.",
  "SELECT f FROM ztab ORDER BY f,@num + n INTO TABLE @tab.",
  "WITH +a AS ( SELECT f FROM ztab ),+b AS ( SELECT f FROM ztab ) SELECT f FROM +b INTO TABLE @tab.",
  "SELECT SINGLE f,n FROM ztab INTO (@c,@num).",
  "UPDATE ztab SET f = @c,n = @num WHERE f = @c.",
];

describe("ABAP SQL, a host variable or a sign directly behind a comma", () => {
  for (const position of positions) {
    it(position, () => {
      for (const list of lists) {
        const abap = position.replace(/\$LIST/g, () => list);
        const expected = parse(abap.replace(/,/g, ", "));
        expect(parse(abap)).to.deep.equal(expected);
        expect(parse(abap.replace(/,/g, ",\n"))).to.deep.equal(expected);
      }
    });
  }

  for (const abap of others) {
    it(abap, () => {
      expect(parse(abap)).to.deep.equal(parse(abap.replace(/,/g, ", ")));
    });
  }

  const invalid = [
    "f@c AS u",
    "f,@ c AS u",
    "f, @ c AS u",
    "f,,@c AS u",
    ",@c AS u",
    "f,@c AS u,",
    "f,-@num AS u",
    "f,(@c ) AS u",
    "f,@(c) AS u",
    "f,@tab[ 1 ]-c AS u",
    "f, n +@num AS u",
    "f, n+@num AS u",
    "f, n -@num AS u",
    "f, f &&@c AS u",
    "coalesce(@c,f ) AS u",
    "coalesce( f@c ) AS u",
    "coalesce( f,@ c ) AS u",
    "round( d,-@num ) AS u",
  ];
  for (const list of invalid) {
    it("not possible: " + list, () => {
      const [statement] = getStatements(`SELECT ${list} FROM ztab INTO TABLE @tab.`, Release.v816);
      expect(statement.get()).to.be.instanceof(Unknown);
    });
  }
});
