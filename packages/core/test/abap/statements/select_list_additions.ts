import {expect} from "chai";
import {getStatements, statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {LanguageVersion, Release} from "../../../src/version";

const b = "BYPASSING BUFFER";
const c = "CONNECTION (con)";
const p = "PACKAGE SIZE 5";
const u = "UP TO 5 ROWS";
const lists = ["f g", "f g h", "f AS a g AS b", "ztab~f ztab~g", "COUNT( * ) MAX( f )", "f g AS package", "f ztab~connection"];

const noLoop: string[] = [];
const loop: string[] = [];
for (const list of lists) {
  for (const a of [b, c, "CONNECTION default", "CONNECTION ('X')", `${b} ${c}`, `${u} ${c} ${b}`]) {
    noLoop.push(
      `SELECT ${list} ${a} FROM ztab INTO TABLE t.`,
      `SELECT ${list} ${a} INTO TABLE t FROM ztab.`,
      `SELECT DISTINCT ${list} ${a} FROM ztab APPENDING CORRESPONDING FIELDS OF TABLE t WHERE f = 'A'.`,
    );
  }
  for (const a of [b, c, `${b} ${c}`]) {
    noLoop.push(
      `SELECT SINGLE ${list} ${a} FROM ztab INTO (f, g) WHERE f = 'A'.`,
      `SELECT SINGLE ${list} ${a} INTO (f, g) FROM ztab WHERE f = 'A'.`,
    );
  }
  for (const a of [p, "PACKAGE SIZE n", "PACKAGE SIZE s-n", `${b} ${p} ${u}`, `${u} ${p} ${c}`, `${p} ${b}`]) {
    loop.push(
      `SELECT ${list} ${a} FROM ztab INTO TABLE t.`,
      `SELECT ${list} ${a} INTO TABLE t FROM ztab WHERE f = 'A'.`,
      `SELECT DISTINCT ${list} ${a} FROM ztab INTO CORRESPONDING FIELDS OF TABLE t.`,
    );
  }
}

statementType(noLoop, "SELECT, a list without commas and an addition directly behind it", Statements.Select);

statementType([
  ...loop,
  `SELECT f g ${c} FROM ztab INTO (f, g).`,
  `SELECT f g ${b} INTO (f, g) FROM ztab.`,
  `SELECT package ${p} FROM ztab INTO TABLE t.`,
  `SELECT f package ${p} FROM ztab INTO TABLE t.`,
], "SELECT, a list without commas and an addition directly behind it, loop", Statements.SelectLoop);

statementType([
  `OPEN CURSOR cu FOR SELECT f g ${c} FROM ztab.`,
  `OPEN CURSOR cu FOR SELECT f g ${b} ${c} FROM ztab.`,
  `OPEN CURSOR cu FOR SELECT f g ${p} FROM ztab.`,
], "OPEN CURSOR, a list without commas and an addition directly behind it", Statements.OpenCursor);

statementExpectFail([
  `SELECT f connection g h FROM ztab INTO TABLE t.`,
  `SELECT f package size FROM ztab INTO TABLE t.`,
  `SELECT f g ${c} h FROM ztab INTO TABLE t.`,
  `SELECT f g ${b} h FROM ztab INTO TABLE t.`,
  `SELECT f g ${b} ${b} FROM ztab INTO TABLE t.`,
  `SELECT f g ${c} ${c} FROM ztab INTO TABLE t.`,
  `SELECT f g ${p} ${p} FROM ztab INTO TABLE t.`,
  `SELECT f g PACKAGE SIZE ( n ) FROM ztab INTO TABLE t.`,
], "SELECT, a list without commas and something wrong behind it");

statementVersionFail([
  {abap: `SELECT f g ${c} FROM ztab INTO TABLE t.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "SELECT, a list without commas and CONNECTION for key users");

describe("SELECT, the columns of a list without commas", () => {
  const columns = (abap: string) => {
    const list = getStatements(abap, Release.v816)[0].findFirstExpression(Expressions.SQLFieldList);
    return list!.findAllExpressions(Expressions.SQLField).map(f => f.concatTokens());
  };

  const tests = [
    {list: `f g ${c}`, expected: ["f", "g"]},
    {list: `f g CONNECTION default`, expected: ["f", "g"]},
    {list: `f g ${b}`, expected: ["f", "g"]},
    {list: `f g ${p}`, expected: ["f", "g"]},
    {list: `f g ${u}`, expected: ["f", "g"]},
    {list: `f package`, expected: ["f", "package"]},
    {list: `package f size buffer g bypassing`, expected: ["package", "f", "size", "buffer", "g", "bypassing"]},
    {list: `f package buffer ${p} ${b}`, expected: ["f", "package", "buffer"]},
    {list: `f bypassing size`, expected: ["f", "bypassing", "size"]},
    {list: `ztab~connection f`, expected: ["ztab~connection", "f"]},
    {list: `f connection`, expected: ["f", "connection"]},
    {list: `f connection AS g h`, expected: ["f", "connection AS g", "h"]},
    {list: `connection f ${c}`, expected: ["connection", "f"]},
    {list: `f ztab~connection ${c}`, expected: ["f", "ztab~connection"]},
  ];
  for (const {list, expected} of tests) {
    it(list, () => {
      expect(columns(`SELECT ${list} FROM ztab INTO TABLE t.`)).to.deep.equal(expected);
    });
  }
});
