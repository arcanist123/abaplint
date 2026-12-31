import {expect} from "chai";
import {getStatements, statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {LanguageVersion, Release} from "../../../src/version";

const where = "WHERE f = 'A'";
const b = "BYPASSING BUFFER";
const c = "CONNECTION (con)";

const betweenIntoAndFrom: string[] = [];
const inFrontOfFrom: string[] = [];
for (const a of [b, c, `${b} ${c}`, `${c} ${b}`]) {
  betweenIntoAndFrom.push(
    `SELECT SINGLE f INTO f ${a} FROM ztab ${where}.`,
    `SELECT SINGLE f INTO f ${a} FROM ztab.`,
    `SELECT SINGLE f g INTO (f, g) ${a} FROM ztab ${where}.`,
    `SELECT SINGLE f INTO f ${a} FROM ztab ${where} GROUP BY f %_HINTS HDB 'x'.`,
    `SELECT SINGLE * INTO CORRESPONDING FIELDS OF w ${a} FROM ztab ${where}.`,
    `SELECT SINGLE * INTO @DATA(x) ${a} FROM ztab ${where}.`,
    `SELECT SINGLE FOR UPDATE * INTO w ${a} FROM ztab ${where}.`,
    `SELECT SINGLE COUNT( * ) INTO n ${a} FROM ztab ${where}.`,
    `SELECT SINGLE f INTO f ${a} FROM ztab CLIENT SPECIFIED ${where}.`,
    `SELECT SINGLE (list) INTO w ${a} FROM (tab) WHERE (cond).`,
  );
  inFrontOfFrom.push(
    `SELECT SINGLE * ${a} FROM ztab INTO w ${where}.`,
    `SELECT SINGLE * ${a} FROM ztab ${where}.`,
    `SELECT SINGLE * ${a} INTO w FROM ztab ${where}.`,
    `SELECT SINGLE f, g ${a} FROM ztab INTO (@f, @g) ${where}.`,
    `SELECT SINGLE FOR UPDATE * ${a} FROM ztab INTO w ${where}.`,
  );
}

statementType([
  ...betweenIntoAndFrom,
  `SELECT SINGLE f INTO f ${c} FROM ztab ${b} ${where}.`,
  `SELECT SINGLE f INTO f ${b} FROM ztab ${c} ${where}.`,
  `SELECT SINGLE f INTO f ${c} FROM ztab CLIENT SPECIFIED ${b} ${where}.`,
  `SELECT SINGLE f INTO f CONNECTION default FROM ztab ${where}.`,
  `SELECT SINGLE f INTO f CONNECTION ('X') ${b} FROM ztab ${where}.`,
], "SELECT SINGLE, CONNECTION and BYPASSING BUFFER between INTO and FROM", Statements.Select);

statementType([
  ...inFrontOfFrom,
  `SELECT SINGLE f ${c} FROM ztab INTO f ${where}.`,
  `SELECT SINGLE f ${b} FROM ztab INTO f ${where}.`,
  `SELECT SINGLE f ${b} ${c} FROM ztab INTO f ${where}.`,
  `SELECT SINGLE f ${c} INTO f FROM ztab ${where}.`,
  `SELECT SINGLE f ${c} INTO f ${b} FROM ztab ${where}.`,
  `SELECT SINGLE f ${b} INTO f ${c} FROM ztab ${where}.`,
  `SELECT SINGLE f ${b} INTO f FROM ztab ${c} ${where}.`,
  `SELECT SINGLE f ${c} FROM ztab ${b} INTO f ${where}.`,
  `SELECT SINGLE f ${c} FROM ztab INTO f ${b} ${where}.`,
  `SELECT SINGLE COUNT( * ) ${c} FROM ztab ${where}.`,
], "SELECT SINGLE, CONNECTION and BYPASSING BUFFER between the list and FROM", Statements.Select);

statementType([
  `SELECT single, f FROM ztab INTO (@f, @g) ${where}.`,
  `SELECT f INTO f ${c} FROM ztab ${where}.`,
  `SELECT f INTO f ${b} ${c} FROM ztab ${where}.`,
  `SELECT f ${c} FROM ztab INTO f ${where}.`,
  `SELECT f INTO f UP TO 5 ROWS ${c} FROM ztab ${where}.`,
], "SELECT, the loops stay loops", Statements.SelectLoop);

statementExpectFail([
  `SELECT SINGLE f INTO f ${c} FROM ztab ${c} ${where}.`,
  `SELECT SINGLE * INTO w ${b} FROM ztab ${b} ${where}.`,
  `SELECT SINGLE * INTO w ${c} ${b} ${c} FROM ztab ${where}.`,
  `SELECT SINGLE * ${c} FROM ztab ${c} INTO w ${where}.`,
  `SELECT SINGLE * ${b} FROM ztab ${b} INTO w ${where}.`,
  `SELECT SINGLE * ${c} INTO w ${c} FROM ztab ${where}.`,
  `SELECT SINGLE * ${c} INTO w FROM ztab ${c} ${where}.`,
  `SELECT SINGLE * INTO w CLIENT SPECIFIED FROM ztab ${where}.`,
  `SELECT SINGLE * INTO @w USING CLIENT '000' FROM ztab ${where}.`,
  `SELECT SINGLE * INTO w ${b} FROM ztab ${where} ${b}.`,
], "SELECT SINGLE, wrong additions in front of FROM");

statementVersionFail([
  {abap: `SELECT SINGLE * INTO w ${c} FROM ztab.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "SELECT SINGLE, CONNECTION in front of FROM for key users");

describe("SELECT SINGLE, the tree with additions in front of FROM", () => {
  const children = (abap: string) => getStatements(abap, Release.v816)[0].findFirstExpression(Expressions.Select)!
    .getChildren().map(node => node.get().constructor.name);

  it("the clauses are in the order of the source", () => {
    expect(children(`SELECT SINGLE f ${b} INTO f ${c} FROM ztab ${where}.`).slice(2)).to.deep.equal([
      "SQLFieldList", "SQLBypassingBuffer", "SQLIntoStructure", "DatabaseConnection", "SQLFrom", "Identifier", "SQLCond"]);
  });
});
