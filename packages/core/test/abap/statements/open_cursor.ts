import {Release, LanguageVersion} from "../../../src/version";
/* eslint-disable max-len */
import {statementType, statementVersion, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";


const tests = [
  "OPEN CURSOR WITH HOLD l_db_cursor FOR SELECT mandt objct FROM usr12 WHERE mandt = lv_mandt.",
  "open cursor l_cursor for select * from ztab.",
  "open cursor l_cursor for select * from ztab connection foo.",
  "OPEN CURSOR WITH HOLD mv_cursor FOR SELECT (iv_select) FROM (iv_from) WHERE (iv_where) GROUP BY (iv_group) ORDER BY (iv_order).",
  "OPEN CURSOR WITH HOLD lv_cursor FOR SELECT (lt_fields) FROM (lv_tab) WHERE (lt_where) %_HINTS DB6 'USE_FOO'.",
  `OPEN CURSOR WITH HOLD lv_cur
    FOR SELECT (name) FROM (tabname)
    CLIENT SPECIFIED
    %_HINTS ORACLE var
            INFORMIX var
            MSSQLNT 'TABLE &TABLE& INDEX=0'.`,
];

statementType(tests, "OPEN CURSOR", Statements.OpenCursor);

const privilegedVersions = [
  {abap: `OPEN CURSOR lv_cursor FOR SELECT * FROM ztab WITH PRIVILEGED ACCESS.`, rel: Release.v752},
  {abap: `OPEN CURSOR WITH HOLD lv_cursor FOR SELECT * FROM ztab WITH PRIVILEGED ACCESS WHERE id = lv_id.`, rel: Release.v752},
];

statementVersion(privilegedVersions, "OPEN CURSOR privileged access", Statements.OpenCursor);

const privilegedVersionsFail = [
  {abap: `OPEN CURSOR lv_cursor FOR SELECT * FROM ztab WITH PRIVILEGED ACCESS.`, rel: Release.v751},
];

statementVersionFail(privilegedVersionsFail, "OPEN CURSOR privileged access");

const optionsVersions = [
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab1 ORDER BY PRIMARY KEY OPTIONS USING ALL CLIENTS.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS PRIVILEGED ACCESS.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS BYPASSING BUFFER.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS CONNECTION foo.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS USING ALL CLIENTS PRIVILEGED ACCESS.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS USING ALL CLIENTS BYPASSING BUFFER.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS USING ALL CLIENTS CONNECTION foo.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS USING ALL CLIENTS PRIVILEGED ACCESS BYPASSING BUFFER.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS USING ALL CLIENTS PRIVILEGED ACCESS CONNECTION foo.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS USING ALL CLIENTS BYPASSING BUFFER CONNECTION foo.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS USING ALL CLIENTS PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION foo.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS PRIVILEGED ACCESS BYPASSING BUFFER.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS PRIVILEGED ACCESS CONNECTION foo.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS BYPASSING BUFFER CONNECTION foo.`, rel: Release.v816},
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION foo.`, rel: Release.v816},
];

statementVersion(optionsVersions, "OPEN CURSOR OPTIONS clause", Statements.OpenCursor);

const optionsVersionsFail = [
  {abap: `OPEN CURSOR @DATA(cursor) FOR SELECT * FROM ztab OPTIONS USING ALL CLIENTS.`, rel: Release.v758},
];

statementVersionFail(optionsVersionsFail, "OPEN CURSOR OPTIONS clause");

const unionTests = [
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ztab.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab UNION SELECT f1 FROM ztab.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ztab USING CLIENT @mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab USING CLIENT @mandt UNION ALL SELECT f1 FROM ztab.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ('ztab') UNION ALL SELECT f1 FROM ztab.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ('ztab') USING CLIENT @mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ('ztab') UNION ALL SELECT f1 FROM ('ztab') USING CLIENT @mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ('ztab') USING CLIENT @mandt UNION ALL SELECT f1 FROM ('ztab').`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ('ztab') USING CLIENT @mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ztab USING CLIENT @mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab USING CLIENT @mandt UNION ALL SELECT f1 FROM ztab CLIENT SPECIFIED WHERE k = @sy-mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ztab.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ztab USING CLIENT @mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ('ztab') USING CLIENT @mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ('ztab') USING CLIENT @mandt.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ('ztab') USING CLIENT @mandt UNION ALL SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @curr.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ztab UNION SELECT f1 FROM ztab.`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab UNION ( SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ztab ).`,
  `OPEN CURSOR @cu FOR SELECT f1 FROM ztab UNION ALL ( SELECT f1 FROM ztab UNION SELECT f1 FROM ztab ).`,
];

statementType(unionTests, "OPEN CURSOR UNION combinations", Statements.OpenCursor);

const withAndDynamic = [
  {abap: "OPEN CURSOR @cu FOR WITH +a AS ( SELECT f FROM ztab ) SELECT f FROM +a.", rel: Release.v751},
  {abap: "OPEN CURSOR WITH HOLD @cu FOR WITH +a AS ( SELECT f FROM ztab ) SELECT f FROM +a.", rel: Release.v751},
  {abap: "OPEN CURSOR @DATA(cu) FOR WITH +a( g ) AS ( SELECT f FROM ztab ), +b AS ( SELECT g FROM +a ) SELECT g FROM +b.", rel: Release.v751},
  {abap: "OPEN CURSOR @cu FOR WITH +a AS ( SELECT f FROM ztab ) SELECT f FROM +a WITH PRIVILEGED ACCESS.", rel: Release.v752},
  {abap: "OPEN CURSOR @cu FOR WITH +a AS ( SELECT f FROM ztab ) SELECT f FROM +a OPTIONS BYPASSING BUFFER.", rel: Release.v816},
  {abap: "OPEN CURSOR @cu FOR (query).", rel: Release.v816},
  {abap: "OPEN CURSOR WITH HOLD @cu FOR (query).", rel: Release.v816},
  {abap: "OPEN CURSOR @DATA(cu) FOR (query) UP TO 5 ROWS OFFSET 5 OPTIONS BYPASSING BUFFER.", rel: Release.v816},
];

statementVersion(withAndDynamic, "OPEN CURSOR FOR WITH and FOR (query)", Statements.OpenCursor);

const versionsFail = [
  {abap: "OPEN CURSOR @cu FOR WITH +a AS ( SELECT f FROM ztab ) SELECT f FROM +a.", rel: Release.v750},
  {abap: "OPEN CURSOR @cu FOR WITH +a AS ( SELECT f FROM ztab ) SELECT f FROM +a.", rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: "OPEN CURSOR @cu FOR (query).", rel: Release.v758},
  // the dynamic form of WITH is not possible here, and the query is either dynamic or static
  {abap: "OPEN CURSOR @cu FOR WITH (query).", rel: Release.v816},
  {abap: "OPEN CURSOR @cu FOR (query) WHERE f = 'A'.", rel: Release.v816},
  {abap: "OPEN CURSOR @cu FOR (query) OPTIONS BYPASSING BUFFER UP TO 5 ROWS.", rel: Release.v816},
  {abap: "OPEN CURSOR @cu FOR (query) INTO TABLE @tab.", rel: Release.v816},
  {abap: "OPEN CURSOR @cu FOR ( query ).", rel: Release.v816},
  {abap: `OPEN CURSOR WITH HOLD l_db_cursor FOR SELECT mandt objct FROM usr12 WHERE mandt = lv_mandt.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `OPEN CURSOR @cu FOR SELECT f1 FROM ztab CLIENT SPECIFIED WHERE k = @sy-mandt.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "OPEN CURSOR");
