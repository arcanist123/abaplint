import {expect} from "chai";
import {MemoryFile, Registry} from "../../../src";

const DECLARATIONS = `REPORT zfoo.
INTERFACE lif.
  CONSTANTS one TYPE i VALUE 1.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES alias FOR lif~one.
    CONSTANTS one TYPE i VALUE 1.
    CLASS-DATA ro TYPE i READ-ONLY.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
TYPES c2 TYPE c LENGTH 2.
TYPES: BEGIN OF ti, a TYPE c LENGTH 2, b TYPE c LENGTH 2, c TYPE c LENGTH 1, n TYPE n LENGTH 1, END OF ti.
TYPES: BEGIN OF t3, a TYPE c LENGTH 3, b TYPE c LENGTH 2, c TYPE c LENGTH 2, d TYPE c LENGTH 2, END OF t3.
TYPES: BEGIN OF tg, a TYPE c LENGTH 2, b TYPE c LENGTH 2, END OF tg.
TYPES: BEGIN OF th, a TYPE c LENGTH 2, b TYPE c LENGTH 2, c TYPE c LENGTH 2, END OF th.
TYPES BEGIN OF r1.
INCLUDE TYPE tg AS g.
TYPES: d TYPE c LENGTH 2, e TYPE c LENGTH 2, f TYPE c LENGTH 2.
TYPES END OF r1.
TYPES BEGIN OF r2.
INCLUDE TYPE tg AS g RENAMING WITH SUFFIX _s.
TYPES END OF r2.
TYPES BEGIN OF r3.
INCLUDE TYPE th AS g.
TYPES d TYPE c LENGTH 2.
TYPES END OF r3.
TYPES: BEGIN OF r5, s TYPE tg, d TYPE c LENGTH 2, END OF r5.
TYPES: BEGIN OF ty, n TYPE n LENGTH 4, d TYPE d, t TYPE t, xx TYPE x LENGTH 2, str TYPE string, xs TYPE xstring, i TYPE i,
  p TYPE p LENGTH 4, u TYPE utclong, r TYPE REF TO data, void TYPE cl_void=>ty, END OF ty.
TYPES: BEGIN OF tm, c TYPE c LENGTH 2, n TYPE n LENGTH 2, i TYPE i, END OF tm.
TYPES: BEGIN OF tw, m TYPE tm, z TYPE c LENGTH 1, END OF tw.
DATA e TYPE STANDARD TABLE OF ti WITH EMPTY KEY.
DATA h TYPE HASHED TABLE OF ti WITH UNIQUE KEY a.
DATA s TYPE SORTED TABLE OF ti WITH NON-UNIQUE KEY a b.
DATA hc TYPE HASHED TABLE OF ti WITH UNIQUE KEY c.
DATA k TYPE STANDARD TABLE OF ti WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY sk COMPONENTS a b WITH UNIQUE HASHED KEY hk COMPONENTS a.
DATA h3 TYPE HASHED TABLE OF t3 WITH UNIQUE KEY a.
DATA s1 TYPE SORTED TABLE OF t3 WITH NON-UNIQUE KEY a.
DATA s3 TYPE SORTED TABLE OF t3 WITH NON-UNIQUE KEY a b c.
DATA sg TYPE SORTED TABLE OF r1 WITH NON-UNIQUE KEY g.
DATA hg TYPE HASHED TABLE OF r1 WITH UNIQUE KEY g.
DATA g5 TYPE SORTED TABLE OF r1 WITH NON-UNIQUE KEY g d e f.
DATA ga TYPE SORTED TABLE OF r1 WITH NON-UNIQUE KEY a.
DATA ba TYPE SORTED TABLE OF r1 WITH NON-UNIQUE KEY b a.
DATA hf TYPE HASHED TABLE OF r2 WITH UNIQUE KEY g.
DATA hh TYPE HASHED TABLE OF r3 WITH UNIQUE KEY g.
DATA hd TYPE HASHED TABLE OF r3 WITH UNIQUE KEY g d.
DATA s5 TYPE SORTED TABLE OF r5 WITH NON-UNIQUE KEY s d.
DATA h5 TYPE HASHED TABLE OF r5 WITH UNIQUE KEY s.
DATA tc TYPE SORTED TABLE OF c2 WITH NON-UNIQUE KEY table_line.
DATA hl TYPE HASHED TABLE OF c2 WITH UNIQUE KEY table_line.
DATA ec TYPE STANDARD TABLE OF c2 WITH EMPTY KEY.
DATA tl TYPE SORTED TABLE OF tg WITH NON-UNIQUE KEY table_line.
DATA lh TYPE HASHED TABLE OF tg WITH UNIQUE KEY table_line.
DATA yn TYPE HASHED TABLE OF ty WITH UNIQUE KEY n.
DATA yd TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY d.
DATA yt TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY t.
DATA yx TYPE HASHED TABLE OF ty WITH UNIQUE KEY xx.
DATA ys TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY str.
DATA yxs TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY xs.
DATA yi TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY i.
DATA yp TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY p.
DATA yu TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY u.
DATA yr TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY r.
DATA yv TYPE HASHED TABLE OF ty WITH UNIQUE KEY void.
DATA sm TYPE SORTED TABLE OF tw WITH NON-UNIQUE KEY m.
DATA hm TYPE HASHED TABLE OF tw WITH UNIQUE KEY m.
DATA tv TYPE HASHED TABLE OF cl_void=>ty WITH UNIQUE KEY a.
DATA: v1 TYPE i, vc1 TYPE c LENGTH 1, vc2 TYPE c LENGTH 2, vc4 TYPE c LENGTH 4, vg TYPE tg, vh TYPE th, str TYPE string, o TYPE REF TO lcl.
DATA: n2 TYPE n LENGTH 2, n4 TYPE n LENGTH 4, n8 TYPE n LENGTH 8, dat TYPE d, x1 TYPE x LENGTH 1, uu TYPE utclong, dref TYPE REF TO data.
CONSTANTS: one TYPE i VALUE 1, zero TYPE i VALUE 0, cc TYPE c LENGTH 1 VALUE '1', cn TYPE n LENGTH 1 VALUE '1'.
CONSTANTS: BEGIN OF cs, one TYPE i VALUE 1, END OF cs.
FIELD-SYMBOLS <i> TYPE i.
`;

const FIRST_ROW = DECLARATIONS.split("\n").length;

/** the messages of each filter, all of them are in one program */
function run(filters: readonly string[]): string[][] {
  const abap = DECLARATIONS + filters.map((f, i) => `DATA(res${i}) = FILTER #( ${f} ).`).join("\n");
  const ret: string[][] = filters.map(() => []);
  for (const issue of new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse().findIssues()) {
    if (["parser_error", "check_syntax", "unknown_types"].includes(issue.getKey())) {
      const row = issue.getStart().getRow() - FIRST_ROW;
      expect(row, issue.getMessage()).to.be.at.least(0);
      ret[row].push(issue.getMessage());
    }
  }
  return ret;
}

describe("syntax, FILTER, an offset or a length behind a key component", () => {
  const valid = [
    // a sorted key, from its start on
    `s WHERE a(1) = 'A'`,
    `s WHERE a(2) = 'AA'`,
    `s WHERE a = 'AA' AND b(1) = 'A'`,
    `s WHERE a(1) IS INITIAL`,
    `s WHERE a(1) IS NOT INITIAL`,
    `s WHERE a+0 IS INITIAL`,
    `s WHERE a(1) < 'A'`,
    `s WHERE a(1) <> 'A'`,
    `s EXCEPT WHERE a(1) = 'A'`,
    `s WHERE a(1) = 'A' AND a+1(1) = 'A' AND b = 'BB'`,
    `s WHERE a(1) = 'A' AND a+1(1) = 'A' AND b(1) = 'B'`,
    `s WHERE b = 'BB' AND a+1 = 'A' AND a(1) = 'B'`,
    `s1 WHERE a(1) = 'A' AND a+1(1) = 'B'`,
    `s1 WHERE a+1(1) = 'B' AND a(1) = 'A'`,
    `s1 WHERE a(1) = 'A' AND a+1(1) = 'B' AND a+2(1) = 'C'`,
    `s3 WHERE a(1) = 'A' AND a+1(2) = 'BB' AND b = 'BB' AND c(1) = 'C'`,
    `s3 WHERE a = 'AAA' AND b = 'BB' AND c(1) = 'C' AND c+1(1) = 'C'`,
    // a hashed key in full
    `h WHERE a(1) = 'A' AND a+1(1) = 'B'`,
    `h WHERE a+1(1) = 'A' AND a(1) = 'B'`,
    `h WHERE a(1) = 'A' AND a+1 = 'B'`,
    `h WHERE a(1) = 'A' AND a+1(*) = 'B'`,
    `h WHERE a(1) = 'A' AND a+1(1) IS INITIAL`,
    `h WHERE a(2) = 'AA'`,
    `h WHERE a+0(2) = 'AA'`,
    `h WHERE a+0 = 'AA'`,
    `h WHERE a(*) = 'AA'`,
    `h WHERE a+0(*) = 'AA'`,
    `h WHERE a() = 'AA'`,
    `h WHERE a+(1) = 'A' AND a+1() = 'A'`,
    `h3 WHERE a(1) = 'A' AND a+1(1) = 'B' AND a+2(1) = 'C'`,
    `h3 WHERE a(1) = 'A' AND a+1(2) = 'BC'`,
    // constants as offset and length
    `h WHERE a(one) = 'A' AND a+one(one) = 'B'`,
    `s WHERE a(cc) = 'A'`,
    `s WHERE a(cn) = 'A'`,
    `s WHERE a(cs-one) = 'A'`,
    `s WHERE a+zero(1) = 'A'`,
    `s WHERE a(lcl=>one) = 'A'`,
    `s WHERE a(lif=>one) = 'A'`,
    `s WHERE a(lcl=>alias) = 'A'`,
    `s WHERE a(lcl=>lif~one) = 'A'`,
    `s WHERE a(o->one) = 'A'`,
    `s WHERE a(cl_void=>one) = 'A'`,
    `s WHERE a+cl_void=>one(1) = 'A'`,
    // the operand
    `s WHERE a(1) = vc1`,
    `s WHERE a(1) = vc2(1)`,
    `s WHERE a(1) = vc2+1`,
    `s WHERE a(1) = space`,
    `s WHERE a(1) = CONV #( str )`,
    `s WHERE a(1) = COND #( WHEN 1 = 1 THEN 'A' )`,
    `s WHERE a(1) = VALUE #( )`,
    // secondary keys
    `k USING KEY sk WHERE a(1) = 'A'`,
    `k USING KEY sk EXCEPT WHERE a(1) = 'A'`,
    `k USING KEY hk WHERE a(1) = 'A' AND a+1 = 'B'`,
    // with a filter table
    `e IN h WHERE c = a(1) AND c = a+1(1)`,
    `e IN h WHERE a(1) = a(1) AND a+1(1) = a+1(1)`,
    `e IN h WHERE a(2) = a`,
    `e IN h WHERE a = a(2)`,
    `e IN hc WHERE a(1) = c`,
    `e IN hc WHERE a+1(1) = c(1)`,
    `e IN s WHERE c = a(1)`,
    `e IN s WHERE a+1(1) = a(1)`,
    `e IN s WHERE a = a AND c = b(1)`,
    `e IN s WHERE c < a(1)`,
    `e EXCEPT IN h WHERE a = a(2)`,
    `e IN k USING KEY sk WHERE c = a(1)`,
    `e IN k USING KEY hk WHERE c = a(1) AND c = a+1(1)`,
    `s USING KEY primary_key IN e WHERE a(1) = c`,
    `s USING KEY primary_key IN e WHERE a(1) = b+1(1)`,
    `h USING KEY primary_key IN e WHERE a(1) = c AND a+1(1) = b(1)`,
    `h USING KEY primary_key IN e WHERE a = b(2)`,
    // table_line
    `tc WHERE table_line(1) = 'A'`,
    `hl WHERE table_line(1) = 'A' AND table_line+1(1) = 'B'`,
    `e IN hl WHERE c = table_line(1) AND c = table_line+1(1)`,
    `e IN tc WHERE a(1) = table_line(1)`,
    `ec IN hc WHERE table_line(1) = c`,
    `tl WHERE table_line(2) = 'AA'`,
    `tl WHERE table_line(1) = 'A'`,
    `tl WHERE a(1) = 'A'`,
    `lh WHERE table_line(4) = 'AABB'`,
    // the group of an include and a structure
    `sg WHERE g(1) = 'A'`,
    `sg WHERE g(3) = 'AAB'`,
    `sg WHERE g-a(1) = 'A'`,
    `sg WHERE a(1) = 'A' AND g-a+1(1) = 'B' AND b = 'BB'`,
    `hg WHERE g(2) = 'AA' AND g+2(2) = 'BB'`,
    `hg WHERE g(2) = 'AA' AND b = 'BB'`,
    `hg WHERE g(4) = 'AABB'`,
    `hg WHERE g(*) = vc4`,
    `hg WHERE g+0 = vc4`,
    `hf WHERE a_s(1) = 'A' AND g-a+1(1) = 'B' AND b_s = 'BB'`,
    `hf WHERE g(4) = 'AABB'`,
    `hh WHERE a = 'AA' AND g+2(4) = 'BBCC'`,
    `hh WHERE g+2(4) = 'BBCC' AND a = 'AA'`,
    `hd WHERE g = vh AND d(1) = 'D' AND d+1(1) = 'D'`,
    `ga WHERE g(2) = 'AA'`,
    `ba WHERE g+2(2) = 'BB'`,
    `s5 WHERE s(2) = 'AA'`,
    `s5 WHERE s-a = 'AA' AND s-b(1) = 'A'`,
    `s5 WHERE s = vg AND d(1) = 'A'`,
    `h5 WHERE s-a = 'AA' AND s+2(2) = 'BB'`,
    // a structure with other components behind the character-like ones
    `sm WHERE m(4) = 'AA12'`,
    `sm WHERE m-c(1) = 'A'`,
    // a substring of a date, a time or a numeric text is a numeric text
    `yn WHERE n(2) = n2 AND n+2 = n2`,
    `yd WHERE d(4) = n4`,
    `yd WHERE d(4) = dat(4)`,
    `yd WHERE d(8) = n8`,
    `yd WHERE d+0 = n8`,
    `yd WHERE d(*) = n8`,
    `yd WHERE d(4) IS INITIAL`,
    `yt WHERE t(2) = n2`,
    `yx WHERE xx(1) = x1 AND xx+1(1) = x1`,
    // not known
    `yv WHERE void(1) = 'A'`,
    `tv WHERE a(1) = 'A'`,
  ];

  const invalid: [string, string][] = [
    [`h WHERE a(1) = 'A'`, `component "a" of key`],
    [`h EXCEPT WHERE a(1) = 'A'`, `component "a" of key`],
    [`h WHERE a(1) = 'A' AND a+1(1) > 'B'`, `only possible with =`],
    [`h3 WHERE a(1) = 'A' AND a+2(1) = 'C'`, `component "a" of key`],
    [`h3 WHERE a(2) = 'AA' AND a+1(2) = 'BC'`, `"a+1(2)" is specified twice`],
    [`s WHERE a+1(1) = 'A'`, `component "a" of key`],
    [`s WHERE a+1(1) = 'A' AND b = 'BB'`, `component "a" of key`],
    [`s WHERE a(1) = 'A' AND b = 'BB'`, `component "a" of key`],
    [`s WHERE a = 'AA' AND b+1(1) = 'B'`, `component "b" of key`],
    [`s WHERE a = 'AA' AND a(1) = 'A'`, `"a(1)" is specified twice`],
    [`s WHERE a = 'AA' AND c(1) = 'A'`, `"c(1)" is not a component of key`],
    [`s1 WHERE a(1) = 'A' AND a+2(1) = 'C'`, `component "a" of key`],
    [`s1 WHERE a(1) = 'A' AND a(1) = 'B'`, `"a(1)" is specified twice`],
    // as many components of the key as there are conditions
    [`s WHERE a(1) = 'A' AND a+1(1) = 'B'`, `component "b" of key`],
    [`s3 WHERE a = 'AAA' AND b(1) = 'B' AND b+1(1) = 'B'`, `component "c" of key`],
    [`g5 WHERE g = vg AND d(1) = 'A' AND d+1(1) = 'A'`, `component "e" of key`],
    // the length of the operand
    [`h WHERE a(1) = 'AA'`, `is not compatible`],
    [`s WHERE a(1) = vc2`, `is not compatible`],
    [`s WHERE a(1) = str`, `is not compatible`],
    [`s WHERE a(1) = 1`, `is not compatible`],
    // outside of the component
    [`s WHERE a(3) = 'A'`, `Length 3 exceeds`],
    [`s WHERE a+2(1) = 'A'`, `Offset 2 is outside`],
    [`s WHERE a+1(2) = 'A'`, `Length 2 exceeds`],
    [`s WHERE a(0) = 'A'`, `must be greater than 0`],
    [`s WHERE a(zero) = 'A'`, `must be greater than 0`],
    [`e IN s WHERE c = a(3)`, `Length 3 exceeds`],
    [`sg WHERE g(5) = 'AABBC'`, `Length 5 exceeds`],
    [`sm WHERE m(5) = 'AA123'`, `Length 5 exceeds`],
    // variables
    [`s WHERE a(v1) = 'A'`, `Only a number or a constant`],
    [`s WHERE a+v1(1) = 'A'`, `Only a number or a constant`],
    [`s WHERE a(sy-index) = 'A'`, `Only a number or a constant`],
    [`s WHERE a(lcl=>ro) = 'A'`, `Only a number or a constant`],
    [`s WHERE a(<i>) = 'A'`, `Only a number or a constant`],
    [`e IN s WHERE c = a(v1)`, `Only a number or a constant`],
    // types without substrings, also if it is the whole component
    [`ys WHERE str(1) = 'A'`, `is not possible for "str(1)" of type "string"`],
    [`ys WHERE str+0 = str`, `is not possible for "str+0" of type "string"`],
    [`yxs WHERE xs(1) = x1`, `of type "xstring"`],
    [`yi WHERE i(4) = 1`, `is not possible for "i(4)" of type "i"`],
    [`yi WHERE i+0 = 1`, `is not possible for "i+0" of type "i"`],
    [`yp WHERE p(4) = 1`, `is not possible for "p(4)"`],
    [`yu WHERE u(8) = uu`, `of type "utclong"`],
    [`yr WHERE r+0 = dref`, `is not possible for "r+0"`],
    [`yd WHERE d(8) = dat`, `is not compatible`],
    [`yd WHERE d(4) = '2020'`, `is not compatible`],
    [`yn WHERE n(2) = '12'`, `is not compatible`],
    [`yx WHERE xx(1) = 'AB'`, `is not compatible`],
    // secondary keys, filter tables and table_line
    [`k USING KEY sk WHERE a+1(1) = 'A'`, `component "a" of key "sk"`],
    [`k USING KEY hk WHERE a(1) = 'A'`, `component "a" of key "hk"`],
    [`e IN h WHERE c = a(1)`, `component "a" of key`],
    [`e IN h WHERE a(1) = a`, `is not compatible`],
    [`e IN h WHERE n = a(1) AND c = a+1(1)`, `is not compatible`],
    [`e IN s WHERE c = a+1(1)`, `component "a" of key`],
    [`e IN s WHERE c = a(1) AND a = b`, `component "a" of key`],
    [`h USING KEY primary_key IN e WHERE a(1) = c`, `component "a" of key`],
    [`hl WHERE table_line(1) = 'A'`, `component "table_line" of key`],
    [`tc WHERE table_line+1(1) = 'A'`, `component "table_line" of key`],
    // the group of an include and a structure
    [`sg WHERE g+2(2) = 'AA'`, `component "a" of key`],
    [`sg WHERE a(1) = 'A' AND g-a(1) = 'B'`, `"g-a(1)" is specified twice`],
    [`hg WHERE g(2) = 'AA'`, `component "b" of key`],
    [`ga WHERE g(3) = 'AAB'`, `"g(3)" is not a component of key`],
    [`ba WHERE g(2) = 'AA'`, `component "b" of key`],
    [`hm WHERE m(4) = 'AA12'`, `component "m-i" of key`],
    // behind a substring of several components there is no other condition
    [`hd WHERE g(6) = 'AABBCC' AND d = 'DD'`, `component "b" of key`],
    [`hg WHERE g(3) = 'AAB' AND g+3(1) = 'B'`, `component "b" of key`],
    [`hg WHERE g(1) = 'A' AND g+1(3) = 'ABB'`, `component "b" of key`],
    [`hh WHERE a = 'AA' AND g+2(3) = 'BBC' AND c+1(1) = 'C'`, `component "c" of key`],
    [`hh WHERE a(1) = 'A' AND a+1(1) = 'A' AND g+2(4) = 'BBCC'`, `component "c" of key`],
    [`ba WHERE g(4) = 'AABB'`, `component "b" of key`],
  ];

  let issues: string[][] = [];
  before(() => {
    issues = run([...valid, ...invalid.map(i => i[0])]);
  });

  valid.forEach((filter, index) => {
    it("valid: " + filter, () => {
      expect(issues[index]).to.deep.equal([]);
    });
  });

  invalid.forEach(([filter, message], index) => {
    it("not possible: " + filter, () => {
      const found = issues[valid.length + index];
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain(message);
    });
  });
});
