import {expect} from "chai";
import {run, same, sameError, scope, invalid} from "./_escape_character_utils";

describe("check_syntax, the escape character in front of the name of a component or key", () => {

  same([
    "row = rows[ !a = 1 ].",
    "row = rows[ !s-a = 1 !b = 2 ].",
    "row = rows[ KEY !k !b = 1 ].",
    "row = rows[ KEY !k COMPONENTS !b = 1 ].",
    "row = rows[ KEY !k INDEX 1 ].",
    "int = ints[ !table_line = 1 ].",
    "READ TABLE rows INTO row WITH KEY !a = 1 !s-b = 'A'.",
    "READ TABLE rows INTO row WITH KEY !k COMPONENTS !b = 1.",
    "READ TABLE rows INTO row WITH TABLE KEY !k COMPONENTS !b = 1.",
    "READ TABLE sorted INTO row WITH TABLE KEY !a = 1.",
    "READ TABLE sorted INTO row INDEX 1 USING KEY !primary_key.",
    "READ TABLE ints INTO int WITH KEY !table_line = 1.",
    "READ TABLE objs INTO obj WITH KEY !table_line->at = 1.",
    "LOOP AT rows INTO row WHERE !a = 1 AND ( !s-b = 'A' OR NOT !b IS INITIAL ).\nENDLOOP.",
    "LOOP AT rows INTO row WHERE !a BETWEEN 1 AND 2 AND !s-b(2) = 'A'.\nENDLOOP.",
    "LOOP AT ints INTO int WHERE !table_line = 1.\nENDLOOP.",
    "LOOP AT rows INTO row USING KEY !k WHERE !b = 1.\nENDLOOP.",
    "LOOP AT rows INTO row USING KEY !primary_key WHERE !a = 1.\nENDLOOP.",
    "DELETE rows WHERE !a = 1.",
    "DELETE rows USING KEY !k WHERE !b > 1.",
    "MODIFY rows FROM row TRANSPORTING !a !s-b WHERE !b = 1.",
    "MODIFY rows FROM row USING KEY !k TRANSPORTING !a WHERE !b = 1.",
    "APPEND LINES OF rows USING KEY !k TO rows.",
    "INSERT LINES OF rows USING KEY !k INTO TABLE sorted.",
    "SORT rows BY !a !s-b DESCENDING.",
    "SORT objs BY !table_line->at.",
    "SORT ints BY !table_line.",
    `LOOP AT rows INTO row GROUP BY ( !x = row-a !n = GROUP SIZE !i = GROUP INDEX ) INTO DATA(group).
  int = group-x + group-n + group-i.
ENDLOOP.`,
    "DATA(c) = VALUE ty_rows( FOR x IN rows USING KEY !k WHERE ( !b = 1 AND !s-a = 2 ) ( x ) ).",
    "DATA(c) = VALUE ty_rows( ( LINES OF rows USING KEY !k ) ).",
    "rows = FILTER #( rows USING KEY !k WHERE !b = 1 ).",
    "rows = FILTER #( rows IN sorted WHERE !b = !a ).",
    "sorted = FILTER #( sorted IN rows USING KEY !k WHERE !a = !b ).",
    "row2 = CORRESPONDING #( row MAPPING !a = !b !b = !s-a ).",
    "row2 = CORRESPONDING #( row MAPPING !a = DEFAULT 1 ).",
    "row2 = CORRESPONDING #( row MAPPING ( !s = !s MAPPING !a = !a ) ).",
    "rows = CORRESPONDING #( rows FROM sorted USING !a = !s-a MAPPING !b = !b ).",
    "rows = CORRESPONDING #( rows FROM sorted USING KEY !primary_key !a = !a ).",
    "TYPES BEGIN OF ty.\nINCLUDE TYPE ty_sub RENAMING WITH SUFFIX !x.\nTYPES END OF ty.\nDATA z TYPE ty.\nint = z-ax.",
    "TYPES ty TYPE ty_sub WITH INDICATORS !ind.\nDATA z TYPE ty.\nCLEAR z-ind.",
  ]);

  // with the escape character it is a name, and not the addition
  it("a component that is called like an addition", () => {
    expect(run("MODIFY rows FROM row TRANSPORTING !where WHERE !a = 1.")).to.deep.equal([]);
    expect(run("SELECT !where FROM @rows AS r WHERE !where = 1 INTO TABLE @DATA(res).\nint = res[ 1 ]-where.")).to.deep.equal([]);
  });

  same([`
INTERFACE lif.
  TYPES ty TYPE i.
  CONSTANTS co TYPE i VALUE 1.
  METHODS m.
ENDINTERFACE.
CLASS sub DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES !ty FOR lif~ty.
    ALIASES !co FOR lif~co.
    ALIASES !m FOR lif~m.
    DATA at TYPE ty VALUE co.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD m.
    at = co.
    m( ).
  ENDMETHOD.
ENDCLASS.`]);

  sameError([
    "row = rows[ !nope = 1 ].",
    "READ TABLE rows INTO row WITH KEY !nope = 1.",
    "READ TABLE sorted INTO row WITH TABLE KEY !b = 1.",
    "READ TABLE rows INTO row WITH KEY !a = row.",
    "LOOP AT rows INTO row WHERE !nope = 1.\nENDLOOP.",
    "LOOP AT rows INTO row WHERE !str+1(1) = 'A'.\nENDLOOP.",
    "LOOP AT rows INTO row USING KEY !nope WHERE !a = 1.\nENDLOOP.",
    "LOOP AT rows INTO row USING KEY !k WHERE !a = 1.\nENDLOOP.",
    "DELETE rows WHERE !nope = 1.",
    "SORT rows BY !nope.",
    "rows = FILTER #( rows USING KEY !k WHERE !a = 1 ).",
    "rows = FILTER #( rows IN sorted WHERE !a = !b ).",
    "rows = FILTER #( rows IN sorted WHERE !a = !str ).",
    "row2 = CORRESPONDING #( row MAPPING !nope = a ).",
    "row2 = CORRESPONDING #( row MAPPING !a = !nope ).",
    "row2 = CORRESPONDING #( row MAPPING !a = a a = b ).",
    "row2 = CORRESPONDING #( row MAPPING ( !a = !a MAPPING b = b ) ).",
    "rows = CORRESPONDING #( rows FROM sorted USING !b = !a ).",
    "rows = CORRESPONDING #( rows FROM sorted USING KEY !nope !a = !a ).",
    "rows = CORRESPONDING #( rows FROM sorted USING !a = !str ).",
  ]);

  invalid([
    "row = rows[ s-!a = 1 ].",
    "row = rows[ !!a = 1 ].",
    "row = rows[ ! a = 1 ].",
    "READ TABLE rows INTO row WITH KEY s-!a = 1.",
    "READ TABLE rows INTO row WITH KEY !!k COMPONENTS b = 1.",
    "READ TABLE objs INTO obj WITH KEY table_line->!at = 1.",
    "DELETE rows WHERE s-!a = 1.",
    "MODIFY rows FROM row TRANSPORTING s-!a WHERE b = 1.",
    "SORT rows BY s-!a.",
    "row2 = CORRESPONDING #( row MAPPING a = s-!a ).",
    "rows = CORRESPONDING #( rows FROM sorted USING a = s-!a ).",
    "int = CAST lcl( obj )->!at.",
    "DELETE FROM DATABASE indx(!ar) ID 'X'.",
  ]);

});

describe("check_syntax, the escape character in front of the names of ABAP SQL", () => {

  same([
    "SELECT !n FROM !ztab INTO TABLE @DATA(res).\nint = res[ 1 ]-n.",
    "SELECT !n, !m AS !x FROM !ztab INTO TABLE @DATA(res).\nint = res[ 1 ]-x.\nSORT res BY x.",
    "SELECT !a~n, !a~f FROM ztab AS !a WHERE !a~f = 'A' ORDER BY !a~n INTO TABLE @DATA(res).\nint = res[ 1 ]-n.",
    "SELECT !ztab~n FROM !ztab INTO TABLE @DATA(res).\nint = res[ 1 ]-n.",
    "SELECT !a~* FROM ztab AS !a INTO TABLE @DATA(res).",
    "SELECT !a~n, !b~m FROM !ztab AS !a INNER JOIN !ztab2 AS b ON !a~f = !b~f INTO TABLE @DATA(res).\nint = res[ 1 ]-n + res[ 1 ]-m.",
    "SELECT !ztab~n, !ztab2~m FROM !ztab INNER JOIN !ztab2 ON !ztab~f = !ztab2~f INTO TABLE @DATA(res).\nint = res[ 1 ]-n.",
    "SELECT * FROM !ztab AS !a INNER JOIN ztab2 AS !b ON a~f = b~f INTO TABLE @DATA(res).\nint = res[ 1 ]-a-n + res[ 1 ]-b-n.",
    "SELECT !f, COUNT( DISTINCT !n ) AS c, MAX( !m ) AS !d FROM ztab GROUP BY !f HAVING MAX( !m ) > 1 INTO TABLE @DATA(res).\nint = res[ 1 ]-d.",
    "SELECT CASE !f WHEN 'A' THEN !n ELSE !m END AS x, !n + !m AS y, ( !n ) AS z FROM ztab INTO TABLE @DATA(res).\nint = res[ 1 ]-y.",
    "SELECT coalesce( !a~n, !a~m ) AS x FROM ztab AS a INTO TABLE @DATA(res).\nint = res[ 1 ]-x.",
    "SELECT SINGLE !n FROM !ztab WHERE !f = 'A' INTO @DATA(res).\nint = res.",
    "SELECT SINGLE !n, !f FROM !ztab INTO (@DATA(res), @DATA(res2)).",
    "SELECT SINGLE !n, !f FROM !ztab INTO @DATA(res).\nint = res-n.",
    "SELECT !n FROM ztab UNION SELECT !m FROM !ztab2 INTO TABLE @DATA(res).",
    "SELECT f FROM ztab WHERE !n IN ( SELECT !n FROM !ztab2 WHERE !f = ztab~f ) INTO TABLE @DATA(res).",
    "SELECT !a, !r~b FROM @rows AS !r ORDER BY !a INTO TABLE @DATA(res).",
    "SELECT f n FROM ztab INTO (row-str, int) WHERE !n > 1 ORDER BY !f !n.\nENDSELECT.",
    "SELECT !n FROM !ztab INTO int UP TO 1 ROWS.\nENDSELECT.",
    "TABLES ztab.\nSELECT SINGLE * FROM !ztab.",
    "TABLES *ztab.\nSELECT SINGLE * FROM !*ztab INTO *ztab.",
  ]);

  it("the types of the inline declarations", () => {
    const code = "SELECT !n AS !x, !a~f FROM !ztab AS !a INTO TABLE @DATA(res).\nSELECT SINGLE !f FROM !ztab INTO @DATA(single).";
    expect(run(code)).to.deep.equal([]);
    expect(scope(code).filter(s => /^(RES|SINGLE) /.test(s))).to.deep.equal([
      "RES Table of Structure\n  * x TYPE ```i```\n  * F TYPE ```c LENGTH 10```",
      "SINGLE ```c LENGTH 10```",
    ]);
  });

  sameError([
    "SELECT !nope FROM !ztab INTO TABLE @DATA(res).",
    "SELECT !n FROM !nope INTO TABLE @DATA(res).",
    "SELECT !nope FROM @rows AS r INTO TABLE @DATA(res).",
    "SELECT !r~nope FROM @rows AS !r INTO TABLE @DATA(res).",
    "SELECT !a FROM @rows AS r ORDER BY !nope INTO TABLE @DATA(res).",
    "SELECT SINGLE * FROM !ztab.",
  ]);

  invalid([
    "SELECT !!n FROM ztab INTO TABLE @DATA(res).",
    "SELECT ! n FROM ztab INTO TABLE @DATA(res).",
    "SELECT !* FROM ztab INTO TABLE @DATA(res).",
    "SELECT !5 FROM ztab INTO TABLE @DATA(res).",
    "SELECT n FROM !!ztab INTO TABLE @DATA(res).",
    "SELECT SINGLE * FROM *!ztab INTO @DATA(res).",
  ]);

});
