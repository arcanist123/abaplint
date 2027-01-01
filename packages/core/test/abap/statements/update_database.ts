import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ExpressionNode, StatementNode, TokenNode} from "../../../src/abap/nodes";
import {statementType, statementExpectFail, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src/version";

const tests = [
  "UPDATE usr02 SET foo = 'bar'.",
  "UPDATE zfoo FROM ls_foo.",
  "UPDATE zfoo.",
  "UPDATE zfoo CLIENT SPECIFIED.",
  "UPDATE zfoo FROM TABLE mt_update.",
  "update zfoo client specified from table lt_table.",
  "UPDATE usr02 SET foo = 'bar' WHERE moo = lv_boo.",
  "UPDATE (c_tabname) SET data_str = iv_data WHERE type = iv_type AND value = iv_value.",
  "UPDATE zfoo CLIENT SPECIFIED SET foo = bar WHERE moo = space.",
  "UPDATE zfoo SET (l_string).",
  "UPDATE zfoo CLIENT SPECIFIED SET foo = bar WHERE moo = SPACE OR boo IS NULL.",
  "UPDATE vekp SET tarag = @lv_tarag, ntvol = @lv_ntvol WHERE venum = @ls_update-venum.",
  "UPDATE table CONNECTION (lv_conn) SET field = value.",
  "UPDATE table CONNECTION my_con SET field = value.",
  "UPDATE table CONNECTION 'R/3*MYCON' SET field = value.",
  "update ztab using client '123' set field = @lv_value.",
  "UPDATE ztab SET column = column + input-menge WHERE val = input-val.",
  "UPDATE ztab SET column = column - 1 WHERE val = input-val.",
  `UPDATE zmoo SET (lt_set).`,
  `UPDATE zmoo SET (lt_set[]).`,
  `UPDATE zmoo CLIENT SPECIFIED SET (lt_set[]).`,
  `UPDATE (gv-bar) CLIENT SPECIFIED SET (lt_set[]).`,
  `UPDATE (gv-bar) CLIENT SPECIFIED SET (lt_set[]) WHERE mandt EQ sy-mandt AND (lt_where[]).`,
  `update /foo/bar from table @tab indicators set structure sdfds.`,
  "UPDATE zfoo FROM @ls_wa.",
  "UPDATE zfoo CLIENT SPECIFIED FROM @ls_wa.",
  "UPDATE zfoo CLIENT SPECIFIED FROM TABLE @lt_wa.",
  "UPDATE ztab SET a = b c = d.",
  "UPDATE ztab SET a = a + 1 b = 2.",
  "UPDATE ztab SET left = right + 1 abs = left.",
];

statementType(tests, "UPDATE", Statements.UpdateDatabase);

const arithFail = [
  "UPDATE ztab SET column = column * 2 WHERE val = input-val.",
  "UPDATE ztab SET column = column / 2 WHERE val = input-val.",
];

statementExpectFail(arithFail, "UPDATE SET arithmetic restricted to + and -");

statementVersionOk([
  "n = abs( n )",
  "n = ABS( N )",
  "n = n + abs( m ) WHERE c = 'a'",
  "n = n - abs( 1 )",
  "n = n -abs( 1 )",
  "n = abs( n + 1 )",
  "n = abs( abs( n ) )",
  "n = coalesce( n, 1 )",
  "n = coalesce( n, m, 1 )",
  "n = coalesce( abs( n ), m, @i )",
  "c = upper( c ), n = 1",
  "n = 1, m = m + abs( 1 ), c = upper( c )",
  "c = concat( 'a', substring( c, 1, 2 ) )",
  "c = CAST( 'a' AS CHAR( 10 ) )",
  "n = n + CAST( '1' AS INT4 )",
  "n = abs( CASE WHEN n = 1 THEN 1 ELSE 2 END )",
  "n = abs( @i )",
  "n = abs( @( i + 1 ) )",
  "n = abs( @( lcl=>m( 1 ) ) )",
  "n = INT4`5`",
  "n = abs( ztab~n )",
  "ztab~n = ztab~n + abs( 1 )",
  "d = dats_add_days( d, 1 )",
  "n = extract_year( d )",
  "p = p + currency_conversion( amount = p, source_currency = w, target_currency = @cu, exchange_rate_date = d )",
  "n = abs( n ) WHERE abs( n ) = abs( m )",
  "n = abs( n ) OPTIONS USING CLIENT '100'",
].map(set => ({abap: "UPDATE ztab SET " + set + ".", rel: Release.v816})), "UPDATE SET with functions", Statements.UpdateDatabase);

statementVersionOk([
  {abap: "UPDATE ztab USING CLIENT @lv SET n = abs( n ).", rel: Release.v816},
  {abap: "UPDATE ztab CONNECTION (con) SET n = abs( n ).", rel: Release.v816},
  {abap: "UPDATE (tab) SET n = abs( n ).", rel: Release.v816},
], "UPDATE SET with functions, additions", Statements.UpdateDatabase);

statementVersionFail([
  "n = abs( n ) + 1",
  "n = abs( n ) - m",
  "n = abs( n ) + abs( n )",
  "n = 1 + abs( n )",
  "n = n + m + abs( 1 )",
  "n = n + abs( 1 ) + 1",
  "n = n * abs( 1 )",
  "n = - abs( 1 )",
  "n = n * 2",
  "n = ( n + 1 )",
  "n = ( abs( 1 ) )",
  "c = c && 'a'",
  "n = CASE WHEN n = 1 THEN 1 ELSE 2 END",
  "n = max( n )",
  "n = COUNT( * )",
  "n = n + SUM( n )",
  "n = nofunc( n )",
  "n = abs( n, 1 )",
  "n = abs( )",
  "n = abs( 1 ),",
].map(set => ({abap: "UPDATE ztab SET " + set + ".", rel: Release.v816})), "UPDATE SET, not possible with functions");

statementVersionOk([
  "n = 1, (dyn)",
  "(dyn), n = 1 WHERE c = 'a'",
  "(dyn), (dyn)",
  "n = 1 (dyn)",
  "(dyn) n = 1",
  "(dyn) (dyn)",
  "n = 1, (dyn), m = 2",
  "n = 1 (dyn) m = 2",
  "(dyn), n = 1, (dyn), m = 2, (dyn)",
  "n = 1,(dyn),(dyn)",
  "(dyn),n = 1",
  "n = 1 ,(dyn)",
  "n = 1, ('M = 1')",
  "n = 1, (`M = 1`)",
  "n = 1, (s-dyn)",
  "n = 1, (me->dyn)",
  "n = 1, (lcl=>dyn)",
  "n = 1, (r->*)",
  "n = 1, (r->*-dyn)",
  "n = 1, (<f>)",
  "n = 1, (t[])",
  "n = 1, (c+1(5))",
  "n = 1, (c(5))",
  "n = n + 1, (dyn)",
  "n = n + 1 (dyn)",
  "n = n - 1 (dyn) m = m + 1",
  "n = n + i (dyn)",
  "n = i (dyn) m = i (dyn)",
  "n = s-n (dyn)",
  "n = c(3) (dyn)",
  "n = @i, (dyn)",
  "n = @( i + 1 ), (dyn)",
  "n = ztab~m, (dyn)",
  "n = ztab~m (dyn)",
  "n = abs( n ), (dyn)",
  "(dyn), n = n -abs( n )",
  "n = 1, (dyn) WHERE (cond)",
  "n = 1 (dyn) WHERE (cond)",
  "(dyn), (dyn) WHERE (cond) AND c = 'a'",
  "(dyn), n = 1 OPTIONS USING CLIENT '100'",
].map(set => ({abap: "UPDATE ztab SET " + set + ".", rel: Release.v816})), "UPDATE SET with dynamic parts", Statements.UpdateDatabase);

statementVersionOk([
  {abap: "UPDATE (tab) SET n = 1, (dyn).", rel: Release.v816},
  {abap: "UPDATE (tab) SET (dyn) n = 1.", rel: Release.v816},
  {abap: "UPDATE ztab USING CLIENT '100' SET n = 1, (dyn).", rel: Release.v816},
  {abap: "UPDATE ztab CLIENT SPECIFIED SET n = 1 (dyn).", rel: Release.v816},
  {abap: "UPDATE ztab CONNECTION (con) SET (dyn), n = 1.", rel: Release.v816},
  {abap: "UPDATE ztab CONNECTION con SET (dyn) (dyn).", rel: Release.v816},
], "UPDATE SET with dynamic parts, additions", Statements.UpdateDatabase);

statementVersionFail([
  "n = 1, (dyn),",
  "(dyn),",
  ", (dyn)",
  "n = 1,, (dyn)",
  "n = 1, (@dyn)",
  "n = 1, ( dyn )",
  "n = 1, (lcl=>m( ))",
  "(dyn)(dyn)",
  "n = (dyn)",
  "n = 1, m = (dyn)",
  "n = n + (dyn)",
  "(dyn) = 1",
  "(dyn), (dyn) = 1",
  "(dyn) + 1",
].map(set => ({abap: "UPDATE ztab SET " + set + ".", rel: Release.v816})), "UPDATE SET, not possible with dynamic parts");

statementVersionOk([
  "n = n -i",
  "n = n -s-n",
  "n = n -s-t-n",
  "n = n -me->n",
  "n = n -o->n",
  "n = n -r->*",
  "n = n -r->*-n",
  "n = n -r->n",
  "n = n -lcl=>n",
  "n = n -<f>",
  "n = n -<f>-n",
  "n = n -sy-index",
  "n = n -c(3)",
  "n = n -c+1(3)",
  "n = n -'5'",
  "n = n -`5`",
  "n = n -text-001",
  "n = n -INT4`5`",
  "n = n -ztab~m",
  "ztab~n = ztab~n -i",
  "n = n -i WHERE c = 'a'",
  "n = n -i m = 1",
  "n = n -i m = m -i",
  "n = n -i, m = 1",
  "n = 1, m = m -i",
  "n = n -i (dyn)",
  "(dyn) n = n -i",
  "n = n -i, (dyn)",
  "n = n -abs( @i )",
  "n = n -abs( 1 ), m = m -i",
  "n = n - -5",
  "n = -5",
].map(set => ({abap: "UPDATE ztab SET " + set + ".", rel: Release.v816})), "UPDATE SET, a minus without a blank behind it", Statements.UpdateDatabase);

statementVersionOk([
  {abap: "UPDATE ztab SET n = n -i.", rel: Release.v702},
  {abap: "UPDATE (tab) SET n = n -i WHERE (cond).", rel: Release.v816},
], "UPDATE SET, a minus without a blank behind it, additions", Statements.UpdateDatabase);

statementVersionFail([
  "n = n -5",
  "n = n -@i",
  "n = n -@( i )",
  "n = n -(i)",
  "n = n -( i )",
  "n = n +i",
  "n = n +5",
  "n = n- i",
  "n = n+ i",
  "n = -i",
  "n = - i",
  "n = - 5",
  "n = -@i",
  "n = -i m = 1",
  "n = 5 -i",
  "n = 5 -5",
  "n = n -i - 1",
  "n = n -i -i",
  "n = n -i- 1",
  "n = n -i + 1",
  "n = n - i -i",
  "n = n -i - abs( 1 )",
  "n = n -lcl=>m( )",
  "n = n -(dyn)",
].map(set => ({abap: "UPDATE ztab SET " + set + ".", rel: Release.v816})), "UPDATE SET, not possible with a minus");

statementVersionOk([
  "n = n +'5'",
  "n = n +`5`",
  "n = n +'5'(001)",
  "n = n +''",
  "n = n +``",
  "n = n +' '",
  "n = n +'5 '",
  "n = n +'a''b'",
  "n = n +`5``6`",
  "n = n +'5' & '6'",
  "n = n +'5'&'6'",
  "n = n +`5` & `6`",
  "n = n +'5' & '6'(001)",
  "ztab~n = ztab~n +'5'",
  "n = ztab~n +'5'",
  "n = n +'5' WHERE c = 'a'",
  "n = n +'5' WHERE c = @c",
  "n = n +'5' m = m +'1'",
  "n = n +'5' m = m -i",
  "n = n +'5', m = m +'1'",
  "n = n +'5', m = 1",
  "n = n +'5', m = abs( m )",
  "n = n +'5' (dyn)",
  "(dyn) n = n +'5'",
  "n = n +'5', (dyn)",
  "(dyn), n = n +'5'",
  "n = n + '5'",
  "n = n + i",
  "n = n + -5",
  "n = +5",
].map(set => ({abap: "UPDATE ztab SET " + set + ".", rel: Release.v816})), "UPDATE SET, a literal directly behind a plus", Statements.UpdateDatabase);

statementVersionOk([
  {abap: "UPDATE ztab SET n = n +'5'.", rel: Release.v702},
  {abap: "UPDATE (tab) SET n = n +'5' WHERE (cond).", rel: Release.v816},
], "UPDATE SET, a literal directly behind a plus, additions", Statements.UpdateDatabase);

statementVersionFail([
  "n = n +text-001",
  "n = n +INT4`5`",
  "n = n +ztab~m",
  "n = n +abs( 1 )",
  "n = n +<f>",
  "n = n +@i",
  "n = n +( '5' )",
  "n = n +|5|",
  "n = n+'5'",
  "n = n++'5'",
  "n = n ++'5'",
  "n = n + +'5'",
  "n = n - +'5'",
  "n = +'5'",
  "n = '5' +'5'",
  "n = 5 +'5'",
  "n = @i +'5'",
  "n = abs( n ) +'5'",
  "n = ( n ) +'5'",
  "n = ( n +'5' )",
  "n = n +'5' + 1",
  "n = n +'5' +'5'",
  "n = n +'5' - i",
  "n = n +'5' -i",
  "n = n +'5'-1",
  "n = n - i +'5'",
  "n = n -i +'5'",
].map(set => ({abap: "UPDATE ztab SET " + set + ".", rel: Release.v816})), "UPDATE SET, not possible with a plus");

describe("UPDATE SET, tree", () => {
  const tree = (abap: string) => {
    const file = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse().getFirstObject() as ABAPObject;
    const dump = (n: ExpressionNode | StatementNode | TokenNode): any =>
      n instanceof TokenNode ? n.getFirstToken().getStr() : [n.get().constructor.name, ...n.getChildren().map(dump)];
    return dump(file.getABAPFiles()[0].getStatements()[0]);
  };

  for (const operand of ["i", "s-n", "me->n", "r->*", "<f>", "'5'", "ztab~m", "abs( n )"]) {
    it("the same with and without a blank behind the minus, " + operand, () => {
      const blank = tree("UPDATE ztab SET n = n - " + operand + ".");
      expect(blank[0]).to.equal("UpdateDatabase");
      expect(tree("UPDATE ztab SET n = n -" + operand + ".")).to.deep.equal(blank);
    });
  }

  for (const operand of ["'5'", "`5`", "''", "'5'(001)", "'5' & '6'", "`5` & `6`", "'5' m = 1", "'5', (dyn)"]) {
    it("the same with and without a blank behind the plus, " + operand, () => {
      const blank = tree("UPDATE ztab SET n = n + " + operand + ".");
      expect(blank[0]).to.equal("UpdateDatabase");
      expect(tree("UPDATE ztab SET n = n +" + operand + ".")).to.deep.equal(blank);
    });
  }
});

statementVersionOk([
  {abap: `UPDATE zalpha FROM TABLE @utab MAPPING FROM ENTITY.`, rel: Release.v816},
  {abap: `UPDATE (lv_tab) FROM TABLE @utab MAPPING FROM ENTITY.`, rel: Release.v816},
  {abap: `UPDATE zalpha FROM TABLE @utab INDICATORS SET STRUCTURE %zind MAPPING FROM ENTITY.`, rel: Release.v816},
  {abap: `UPDATE (lv_tab) FROM TABLE @utab INDICATORS SET STRUCTURE %zind MAPPING FROM ENTITY.`, rel: Release.v816},
  {abap: `UPDATE zalpha FROM @wa INDICATORS NOT NULL STRUCTURE %zind.`, rel: Release.v816},
], "UPDATE MAPPING FROM ENTITY and INDICATORS", Statements.UpdateDatabase);

statementVersionOk([
  {abap: `UPDATE zalpha SET c1 = '#' WHERE c2 = @lv OPTIONS USING CLIENT @lv.`, rel: Release.v816},
  {abap: `UPDATE zalpha FROM TABLE @utab MAPPING FROM ENTITY OPTIONS USING CLIENT @lv.`, rel: Release.v816},
  {abap: `UPDATE zalpha FROM TABLE @utab OPTIONS PRIVILEGED ACCESS.`, rel: Release.v816},
], "UPDATE DML OPTIONS", Statements.UpdateDatabase);

const versionsFail = [
  {abap: `UPDATE zfoo CLIENT SPECIFIED.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "UPDATE CLIENT SPECIFIED");