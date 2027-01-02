import {Release, LanguageVersion} from "../../../src/version";
import {statementType, statementVersionOk, statementVersionFail, statementExpectFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";


const tests = [
  `WITH +cte AS ( SELECT mandt FROM ztable CLIENT SPECIFIED )
    SELECT * FROM +cte WHERE mandt = @sy-mandt INTO TABLE @DATA(result).`,

  `WITH
  +carriers AS ( SELECT FROM scarr
                        FIELDS carrid, carrname )
  SELECT FROM spfli AS s
           INNER JOIN +carriers AS c
             ON s~carrid = c~carrid
         FIELDS c~carrname, s~connid
         WHERE s~carrid = 'UA'
         INTO TABLE @FINAL(itab)
         UP TO 10 ROWS.`,

  `WITH +cte1 AS ( SELECT col1, col2 FROM ztab1 ),
       +cte2 AS ( SELECT t1~col1, t2~col1 FROM +cte1 AS t1 CROSS JOIN +cte1 AS t2 )
    SELECT FROM +cte2 FIELDS col1 INTO TABLE @DATA(lt_r).`,

  `WITH +cte( col1, col2 ) AS ( SELECT id, val FROM ztab )
    SELECT FROM +cte FIELDS col1 INTO TABLE @DATA(lt_r).`,

  `WITH +cte AS ( SELECT FROM ( ztab1 AS t1
                    INNER JOIN ztab2 AS t2 ON t1~id = t2~id )
                    LEFT OUTER JOIN ztab3 AS t3 ON t3~id = t1~id
                  FIELDS t1~id, t2~val
                  WHERE t1~id = @lv_id )
    SELECT FROM +cte FIELDS id INTO TABLE @DATA(lt_r).`,

  `WITH +cte AS ( SELECT FROM ztab1 AS t1
                    INNER JOIN ztab2 AS t2 ON
                    CASE t1~col
                      WHEN @lv_1 THEN 1
                      ELSE 0
                    END = 1
                  FIELDS t1~col, t2~val )
    SELECT FROM +cte FIELDS col INTO TABLE @DATA(lt_r).`,

  `WITH +cte AS ( SELECT FROM ztab
                  FIELDS id,
                    COALESCE( CASE col WHEN @lv_1 THEN col ELSE @lv_2 END, @lv_3 ) AS result )
    SELECT FROM +cte FIELDS id INTO TABLE @DATA(lt_r).`,

  `WITH +cte AS ( SELECT FROM ztab
                  FIELDS id, CAST( col AS INT1 ) AS casted )
    SELECT FROM +cte FIELDS id INTO TABLE @DATA(lt_r).`,

  `WITH +cte1 AS ( SELECT col1 FROM ztab1 ),
       +cte2 AS ( SELECT FROM +cte1 FIELDS col1
                  UNION
                  SELECT FROM +cte1 FIELDS col1 )
    SELECT FROM +cte2 FIELDS col1 INTO TABLE @DATA(lt_r).`,

];

statementType(tests, "WITH", Statements.With);

const privilegedVersions = [
  {abap: `WITH +cte AS ( SELECT mandt FROM ztable WITH PRIVILEGED ACCESS )
    SELECT * FROM +cte INTO TABLE @DATA(result).`, rel: Release.v752},

  {abap: `WITH +cte AS ( SELECT mandt FROM ztable WITH PRIVILEGED ACCESS )
    SELECT * FROM +cte WITH PRIVILEGED ACCESS INTO TABLE @DATA(result).`, rel: Release.v752},

  {abap: `WITH +cte AS ( SELECT mandt FROM ztable )
    SELECT * FROM +cte INTO TABLE @DATA(result) PRIVILEGED ACCESS.`, rel: Release.v758},
];

statementVersionOk(privilegedVersions, "WITH privileged access", Statements.With);

const privilegedVersionsFail = [
  {abap: `WITH +cte AS ( SELECT mandt FROM ztable WITH PRIVILEGED ACCESS )
    SELECT * FROM +cte INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +cte AS ( SELECT mandt FROM ztable )
    SELECT * FROM +cte INTO TABLE @DATA(result) PRIVILEGED ACCESS.`, rel: Release.v756},

  {abap: `WITH +cte AS ( SELECT mandt FROM ztable )
    SELECT * FROM +cte INTO TABLE @DATA(result) PRIVILEGED ACCESS.`, rel: Release.v757},
];

statementVersionFail(privilegedVersionsFail, "WITH privileged access");

statementVersionOk([
  {abap: `WITH +p AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\zassoc AS llt )
    SELECT col1 FROM +p AS p WHERE col2 = 'AB' AND col3 = @sy-repid INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\zassoc1, \\zassoc2 )
    SELECT col1 FROM +a WHERE col3 = @sy-repid INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\zassoc AS x ),
         +b AS ( SELECT * FROM +a ) WITH ASSOCIATIONS ( \\x AS y )
    SELECT col1 FROM +b WHERE col3 = @sy-repid INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\x ),
         +b AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\y ),
         +c AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\z )
    SELECT * FROM +a INTO TABLE @DATA(r).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\zassoc AS x ),
         +b AS ( SELECT * FROM +a ) WITH ASSOCIATIONS ( \\x AS y ),
         +c AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\zassoc1, \\zassoc2 )
    SELECT col1 FROM +a WHERE col3 = @sy-repid INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT FROM zcds( p_langu = @sy-langu ) AS t FIELDS * ) WITH ASSOCIATIONS ( \\zassoc AS x ),
         +b AS ( SELECT FROM +a FIELDS * ) WITH ASSOCIATIONS ( \\x AS y ),
         +c AS ( SELECT FROM ztab AS t FIELDS * ) WITH ASSOCIATIONS ( \\zassoc1, \\zassoc2 )
    SELECT col1 FROM +b WHERE col3 = @sy-repid INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT col1 AS r, col2 AS a FROM ztab WHERE col3 = @sy-repid ),
          +b AS ( SELECT FROM ztab2 FIELDS col1, col2, \\zassoc-col1 AS v1, \\zassoc-col2 AS v2 )
               WITH ASSOCIATIONS ( \\zassoc\\zassoc2[ WHERE col1 LIKE '%e%' ] AS foo REDIRECTED TO +a VIA ztab )
    SELECT FROM +b AS result FIELDS \\foo[ WHERE col1 < 6 ]-r
      WHERE col3 = @sy-repid INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +cte AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS ( \\_spfli )
    SELECT * FROM +cte\\_spfli AS spfli INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT col1, col2 FROM ztab ) WITH ASSOCIATIONS ( \\zassoc ),
          +b AS ( SELECT FROM zcds( p_langu = @sy-langu ) FIELDS * ) WITH ASSOCIATIONS ( \\zassoc2 AS t )
    SELECT col1 FROM +a WHERE col3 = @sy-repid INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT * FROM ztab ) WITH ASSOCIATIONS (lv_assoc)
    SELECT * FROM +a INTO TABLE @DATA(result).`, rel: Release.v751},
], "WITH ASSOCIATIONS", Statements.With);

statementVersionOk([
  {abap: `WITH +a AS ( SELECT col1, col2 FROM ztab WHERE col3 = @sy-repid ) WITH HIERARCHY t1
    SELECT * FROM +a INTO TABLE @DATA(result).`, rel: Release.v751},

  {abap: `WITH +a AS ( SELECT * FROM ztab AS t1 WHERE col3 = @sy-repid ) WITH HIERARCHY t1 WITH ASSOCIATIONS ( \\zassoc )
    SELECT * FROM +a INTO TABLE @DATA(result).`, rel: Release.v751},
], "WITH HIERARCHY", Statements.With);

statementType([
  `SELECT col FROM ztab INTO @wa.`,
], "SELECT parses as SelectLoop not With", Statements.SelectLoop);

statementType([
  `SELECT col FROM ztab INTO TABLE @lt.`,
  `SELECT SINGLE col FROM ztab INTO @wa.`,
], "SELECT parses as Select not With", Statements.Select);

const isWithLoopTests = [
  `WITH +cte AS ( SELECT col FROM ztab ) SELECT FROM +cte FIELDS col INTO TABLE @lt.`,
  `WITH +cte AS ( SELECT col FROM ztab ) SELECT FROM +cte FIELDS col INTO TABLE @DATA(lt_r).`,
];
statementType(isWithLoopTests, "isWithLoop → With (not loop)", Statements.With);

const isWithLoopLoopTests = [
  `WITH +cte AS ( SELECT col FROM ztab ) SELECT FROM +cte FIELDS col INTO @wa.`,
  `WITH +cte AS ( SELECT col FROM ztab ) SELECT FROM +cte FIELDS col INTO TABLE @lt PACKAGE SIZE 10.`,
  `WITH +cte AS ( SELECT col FROM ztab ) SELECT FROM +cte FIELDS col INTO (lv1, lv2).`,
];
statementType(isWithLoopLoopTests, "isWithLoop → WithLoop", Statements.WithLoop);

statementExpectFail([
  `WITH +cte AS ( SELECT col FROM ztab ) SELECT FROM +cte FIELDS col INTO @wa PACKAGE SIZE 10.`,
], "PACKAGE SIZE requires INTO TABLE in WITH");

const clientSpecifiedFail = [
  {abap: `WITH +cte AS ( SELECT mandt FROM ztable CLIENT SPECIFIED )
    SELECT * FROM +cte WHERE mandt = @sy-mandt INTO TABLE @DATA(result).`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `WITH +cte AS ( SELECT col FROM ztab )
    SELECT FROM +cte FIELDS col INTO TABLE @DATA(lt_r).`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(clientSpecifiedFail, "WITH CLIENT SPECIFIED");

statementType([
  `WITH +cte AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( JOIN ztarget AS xx ON 1 = 1 )
   SELECT k FROM +cte INTO TABLE @lt.`,
  `WITH +cte AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( JOIN MANY TO ONE ztarget AS xx ON 1 = 1 )
   SELECT k FROM +cte INTO TABLE @lt.`,
  `WITH +cte AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( JOIN ONE TO MANY ztarget AS xx ON +cte~k = xx~k )
   SELECT k FROM +cte INTO TABLE @lt.`,
  `WITH +cte AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( JOIN #my_tag MANY TO ONE ztarget AS xx ON +cte~k = xx~k )
   SELECT k FROM +cte INTO TABLE @lt.`,
  `WITH +cte AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( JOIN EXACT ONE TO ONE ztarget AS xx ON +cte~k = xx~k )
   SELECT k FROM +cte INTO TABLE @lt.`,
], "WITH ASSOCIATIONS defining new association (JOIN)", Statements.With);

statementType([
  `WITH +cte1 AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( +cte1~\\zassoc1 )
   SELECT k FROM +cte1 INTO TABLE @lt.`,
  `WITH +cte1 AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( +cte1~\\zassoc1 AS x )
   SELECT k FROM +cte1 INTO TABLE @lt.`,
  `WITH +cte1 AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( +cte1~\\zassoc1[ #my_tag ] AS x )
   SELECT k FROM +cte1 INTO TABLE @lt.`,
  `WITH +cte1 AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( +cte1~\\zassoc1[ #my_tag LEFT OUTER ] AS x )
   SELECT k FROM +cte1 INTO TABLE @lt.`,
  `WITH +cte1 AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( +cte1~\\zassoc1[ #my_tag ONE TO ONE ] AS x )
   SELECT k FROM +cte1 INTO TABLE @lt.`,
  `WITH +cte1 AS ( SELECT * FROM ztab )
   WITH ASSOCIATIONS ( +cte1~\\zassoc1[ #my_tag WHERE zcol = @lv ] AS x )
   SELECT k FROM +cte1 INTO TABLE @lt.`,
], "WITH ASSOCIATIONS qualified +cte~\\assoc path", Statements.With);

statementType([
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT +a~matnr FROM +a INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT +a~matnr, +a~ernam FROM +a INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT matnr, +a~ernam FROM +a INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT +a~matnr AS m FROM +a INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT +a~* FROM +a INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT FROM +a FIELDS +a~matnr INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr, qty FROM mara ) SELECT matnr, MAX( qty ) AS s FROM +a GROUP BY +a~matnr INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr, qty FROM mara ) SELECT matnr FROM +a ORDER BY +a~matnr INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr, qty FROM mara ) SELECT +a~qty + +a~qty AS d FROM +a INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr, qty FROM mara ) SELECT CASE +a~matnr WHEN 'A' THEN 'B' END AS d FROM +a INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT +a~matnr, m~ernam FROM +a INNER JOIN mara AS m ON m~matnr = +a~matnr INTO TABLE @DATA(lt).`,
  `WITH +a AS ( SELECT matnr, SUM( qty ) AS qty FROM mara GROUP BY matnr )
   SELECT +a~matnr,
          SUM( +a~qty ) AS qty,
          CAST( CAST( COUNT( * ) AS CHAR( 20 ) ) AS NUMC( 5 ) ) AS cnt
     FROM +a
     GROUP BY +a~matnr
     ORDER BY matnr
     INTO CORRESPONDING FIELDS OF TABLE @et_entityset.`,
], "WITH, +cte~field in field list, GROUP BY and ORDER BY", Statements.With);

statementType([
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT +a~matnr FROM +a INTO @DATA(ls).`,
], "WITH, +cte~field in field list, loop", Statements.WithLoop);

statementExpectFail([
  `WITH +a AS ( SELECT matnr FROM mara ) SELECT +matnr FROM +a INTO TABLE @DATA(lt).`,
], "WITH, + prefix requires a qualified field");

// the look at the main query must not see the common table expressions, and the other way round
const commonTableExpressions = [
  "+cte AS ( SELECT col, num FROM ztab )",
  "+cte AS ( SELECT col, MAX( num ) AS num FROM ztab GROUP BY col )",
  "+cte AS ( SELECT MAX( col ) AS col, MAX( num ) AS num FROM ztab )",
  "+one AS ( SELECT col, num FROM ztab ), +cte AS ( SELECT col, num FROM +one UNION SELECT col, num FROM ztab )",
];

function withMainQueries(queries: readonly string[]): string[] {
  return queries.flatMap(query => commonTableExpressions.map(cte => `WITH ${cte}\n  ${query}.`));
}

statementType(withMainQueries([
  `SELECT SINGLE col, num FROM +cte INTO @DATA(row)`,
  `SELECT SINGLE FROM +cte FIELDS col, num WHERE num > 1 INTO @DATA(row)`,
  `SELECT SINGLE * FROM +cte INTO @DATA(row)`,
  `SELECT SINGLE col, num FROM +cte INTO (@a, @b)`,
  `SELECT SINGLE col, num FROM +cte INTO CORRESPONDING FIELDS OF @wa`,
  `SELECT SINGLE col, num FROM +cte INTO NEW @DATA(ref)`,
  `SELECT SINGLE (dyn) FROM +cte INTO @wa`,
  `SELECT SINGLE col FROM (dyn) INTO @a`,
  `SELECT SINGLE col, MAX( num ) AS m FROM +cte GROUP BY col INTO @DATA(row)`,
  `SELECT COUNT( * ) FROM +cte INTO @DATA(count)`,
  `SELECT COUNT(*) FROM +cte INTO @count`,
  `SELECT COUNT( DISTINCT col ) FROM +cte INTO @DATA(count)`,
  `SELECT COUNT( * ) FROM (dyn) INTO @DATA(count)`,
  `SELECT FROM +cte FIELDS MAX( num ) AS m WHERE num > 1 INTO @DATA(m)`,
  `SELECT MAX( num ) AS m, COUNT( * ) AS k FROM +cte INTO @DATA(agg)`,
  `SELECT MAX( num ) AS m, COUNT( * ) AS k FROM +cte INTO (@a, @b)`,
  `SELECT MAX( num ) AS m, COUNT( * ) AS k FROM +cte INTO (@DATA(a), @DATA(b))`,
  `SELECT MAX( num ) AS m, COUNT( * ) AS k FROM +cte INTO NEW @DATA(ref)`,
  `SELECT MAX( num ) AS num FROM +cte INTO CORRESPONDING FIELDS OF @wa`,
  `SELECT DISTINCT MAX( num ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT MAX( num ) AS m FROM +cte INTO @DATA(m) UP TO 1 ROWS`,
  `SELECT MAX( num ) AS m FROM +cte HAVING COUNT( * ) > 1 INTO @DATA(m)`,
  `SELECT MAX( num ) + 1 AS m FROM +cte INTO @DATA(m)`,
  `SELECT ( MAX( num ) + MIN( num ) ) * 2 AS m FROM +cte INTO @DATA(m)`,
  `SELECT CAST( MAX( num ) AS CHAR( 11 ) ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT coalesce( MAX( num ), 0 ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT CASE WHEN MAX( num ) > 1 THEN 'A' ELSE 'B' END AS m FROM +cte INTO @DATA(m)`,
  `SELECT SUM( CASE WHEN num > 1 THEN 1 ELSE 0 END ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT 'X' AS l, MAX( num ) AS m FROM +cte INTO @DATA(row)`,
  `SELECT MAX( num ) AS m, @a AS l FROM +cte INTO @DATA(row)`,
  `SELECT MAX( MAX( num ) ) OVER( ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT MAX( num ) AS m, COUNT( * ) OVER( ) AS k FROM +cte INTO @DATA(row)`,
  `SELECT MAX( num ) AS m FROM +cte WHERE col IN ( SELECT col FROM ztab GROUP BY col ) INTO @DATA(m)`,
  `SELECT MAX( num ) AS m FROM +cte WHERE col IN ( SELECT col FROM ztab UNION SELECT col FROM ztab ) INTO @DATA(m)`,
  `SELECT MAX( x~num ) AS m FROM +cte AS x INNER JOIN ztab AS y ON x~col = y~col INTO @DATA(m)`,
  `SELECT col, num FROM +cte APPENDING TABLE @tab`,
  `SELECT MAX( num ) AS num FROM +cte APPENDING CORRESPONDING FIELDS OF TABLE @tab`,
  `SELECT col, num FROM +cte INTO TABLE NEW @DATA(ref)`,
  `SELECT MAX( num ) AS m FROM +cte UNION ALL SELECT MIN( num ) AS m FROM +cte INTO TABLE @DATA(tab)`,
]), "WITH, main query without a loop", Statements.With);

statementType(withMainQueries([
  `SELECT col, num FROM +cte INTO @DATA(row)`,
  `SELECT * FROM +cte INTO @DATA(row)`,
  `SELECT DISTINCT col FROM +cte INTO @DATA(col)`,
  `SELECT col FROM +cte ORDER BY col INTO @DATA(col)`,
  `SELECT col, num FROM +cte INTO @DATA(row) UP TO 1 ROWS`,
  `SELECT 'X' AS l FROM +cte INTO @DATA(l)`,
  `SELECT 'X' AS l FROM +cte HAVING COUNT( * ) > 1 INTO @DATA(l)`,
  `SELECT MAX( num ) AS m FROM +cte GROUP BY col INTO @DATA(m)`,
  `SELECT col, MAX( num ) AS m FROM +cte GROUP BY col ORDER BY col INTO (@a, @b)`,
  `SELECT col FROM +cte GROUP BY col HAVING COUNT( * ) > 1 INTO @DATA(col)`,
  `SELECT MAX( num ) AS m FROM +cte GROUP BY (dyn) INTO @a`,
  `SELECT MAX( num ) OVER( PARTITION BY col ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT MAX( num ) OVER( PARTITION BY col ) + 1 AS m, col FROM +cte INTO @DATA(row)`,
  `SELECT ROW_NUMBER( ) OVER( ORDER BY col ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT MAX( MAX( num ) ) OVER( ) AS m FROM +cte GROUP BY col INTO @DATA(m)`,
  `SELECT col FROM +cte WHERE num = ( SELECT MAX( num ) FROM +cte ) INTO @DATA(col)`,
  `SELECT col FROM +cte WHERE EXISTS ( SELECT col FROM +cte GROUP BY col HAVING COUNT( * ) > 1 ) INTO @DATA(col)`,
  `SELECT MAX( num ) AS m FROM +cte UNION SELECT MIN( num ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT col FROM +cte INTERSECT SELECT col FROM ztab INTO @DATA(col)`,
  `SELECT MAX( num ) AS m FROM +cte EXCEPT SELECT MIN( num ) AS m FROM +cte INTO @DATA(m)`,
  `SELECT (dyn) FROM +cte INTO @wa`,
  `SELECT ('COUNT(*)') FROM +cte INTO @a`,
  `SELECT MAX( num ) FROM +cte INTO TABLE @DATA(tab) PACKAGE SIZE 5`,
  `SELECT col, num FROM +cte APPENDING TABLE @tab PACKAGE SIZE 5`,
]), "WITH, main query with a loop", Statements.WithLoop);

// not valid, there is no target
statementType(withMainQueries([
  "SELECT COUNT( * ) FROM +cte",
  "SELECT SINGLE col FROM +cte",
]), "WITH, main query without INTO", Statements.WithLoop);
