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