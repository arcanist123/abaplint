import {statementType, statementVersionOk, statementVersionFail, statementExpectFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Version, Release, LanguageVersion} from "../../../src/version";

const tests = [
  "CREATE DATA et_table LIKE io_grid->mt_outtab.",
  "create data wa like line of <f_excel_tab>.",
  "CREATE DATA lr_tab_ref TYPE STANDARD TABLE OF (pv_tabname).",
  "CREATE DATA lr_data LIKE STANDARD TABLE OF <fs_comp>.",
  "CREATE DATA lr_format TYPE STANDARD TABLE OF (<ls_foo>-tabname) WITH DEFAULT KEY.",
  "CREATE DATA lr_area TYPE REF TO zcl_area.",
  "CREATE DATA wo_data   TYPE HANDLE lo_table.",
  "CREATE DATA lr_data TYPE HANDLE <lo_type>.",
  "CREATE DATA lr_data TYPE HANDLE ls_meta-type.",
  "CREATE DATA lr_data TYPE HANDLE lr_type->*.",
  "CREATE DATA lr_data TYPE HANDLE me->mo_type.",
  "CREATE DATA result TYPE n LENGTH lv_length.",
  "CREATE DATA result TYPE p LENGTH lv_length DECIMALS lv_decimals.",
  "CREATE DATA dref.",
  "CREATE DATA result LIKE TABLE OF <ls>.",
  "CREATE DATA result TYPE TABLE OF (ls_foo-bar).",
  "CREATE DATA lr_data TYPE LINE OF (type_ddic).",
  "CREATE DATA lr_data LIKE HASHED TABLE OF <lv_buf> WITH UNIQUE KEY (lv_key).",
  "CREATE DATA result TYPE STANDARD TABLE OF (foo) WITH NON-UNIQUE KEY (bar).",
  "create data foo-bar area handle lv_hdl like lv_bar.",
  "CREATE DATA lv_ref AREA HANDLE lr_instance LIKE lt_foo.",
  "CREATE DATA lr_data TYPE STANDARD TABLE OF (name) WITH NON-UNIQUE DEFAULT KEY.",
  "CREATE DATA lr_data LIKE STANDARD TABLE OF <l_data> INITIAL SIZE l_size.",
  "CREATE DATA lr_data TYPE HASHED TABLE OF (mv_tabname) WITH UNIQUE KEY (lt_key).",
  "create data lt_ref type sorted table of (iv_tabname) with unique key foo bar.",
  "CREATE DATA ref TYPE STANDARD TABLE OF (table) WITH KEY (key).",
  "CREATE DATA rr_data TYPE TABLE OF REF TO data.",
  "CREATE DATA ref TYPE STANDARD TABLE OF REF TO data.",
  "CREATE DATA ref TYPE STANDARD TABLE OF REF TO (name) WITH EMPTY KEY.",
  "CREATE DATA ref TYPE STANDARD TABLE OF REF TO data INITIAL SIZE size WITH DEFAULT KEY.",
  "CREATE DATA ref TYPE STANDARD TABLE OF REF TO data WITH DEFAULT KEY INITIAL SIZE size.",
  "CREATE DATA ref TYPE SORTED TABLE OF REF TO data WITH UNIQUE KEY table_line.",
  "CREATE DATA ref TYPE SORTED TABLE OF REF TO (name) WITH NON-UNIQUE KEY table_line.",
  "CREATE DATA ref TYPE HASHED TABLE OF REF TO data WITH UNIQUE KEY table_line.",
  "CREATE DATA ref AREA HANDLE handle TYPE STANDARD TABLE OF REF TO zcl_area.",
  "CREATE DATA ref TYPE STANDARD TABLE OF ref WITH DEFAULT KEY.",
  "CREATE DATA lr_data TYPE STANDARD TABLE OF (foo-bar) WITH EMPTY KEY.",
  "CREATE DATA casting_table TYPE STANDARD TABLE OF (table_name) WITH EMPTY KEY.",
  "CREATE DATA ref TYPE STANDARD TABLE OF i INITIAL SIZE 5 WITH DEFAULT KEY.",
  "CREATE DATA ref TYPE STANDARD TABLE OF i INITIAL SIZE size WITH EMPTY KEY.",
  "CREATE DATA ref TYPE TABLE OF i INITIAL SIZE size WITH NON-UNIQUE KEY table_line.",
  "CREATE DATA ref TYPE TABLE OF REF TO data INITIAL SIZE size WITH KEY table_line.",
  "CREATE DATA ref TYPE SORTED TABLE OF ty_row INITIAL SIZE size WITH UNIQUE KEY foo bar.",
  "CREATE DATA ref TYPE HASHED TABLE OF (name) INITIAL SIZE ref->size WITH UNIQUE KEY (key).",
  "CREATE DATA ref AREA HANDLE handle LIKE SORTED TABLE OF row INITIAL SIZE <size> WITH NON-UNIQUE KEY foo.",
  "CREATE DATA ref LIKE TABLE OF row INITIAL SIZE size WITH KEY size initial.",
  "CREATE DATA ref LIKE TABLE OF row WITH KEY size initial INITIAL SIZE size.",
  "CREATE DATA ref LIKE TABLE OF row WITH KEY initial INITIAL SIZE size.",
  "CREATE DATA ref TYPE TABLE OF ty_row WITH NON-UNIQUE KEY struc-comp.",
  "CREATE DATA ref TYPE STANDARD TABLE OF (name) WITH KEY struc-comp foo.",
  "CREATE DATA ref TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY foo struc-comp bar INITIAL SIZE size.",
  "CREATE DATA ref TYPE HASHED TABLE OF ty_row INITIAL SIZE ref-size WITH UNIQUE KEY struc-comp struc-foo.",
  "CREATE DATA ref LIKE SORTED TABLE OF row WITH NON-UNIQUE KEY !struc-comp.",
  "CREATE DATA ref LIKE TABLE OF row WITH KEY /foo/struc-/foo/comp /foo/2nd.",
  "CREATE DATA ref LIKE TABLE OF row WITH KEY initial-size size-initial with-key unique-length.",
];

statementType(tests, "CREATE DATA", Statements.CreateData);

statementVersionOk([
  {abap: "CREATE DATA casting_table TYPE STANDARD TABLE OF (table_name) WITH EMPTY KEY.", rel: Version.OpenABAP},
], "CREATE DATA", Statements.CreateData);

statementVersionFail([
  {abap: "CREATE DATA lr_ref TYPE REF TO data.", rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "CREATE DATA not allowed in KeyUser");

statementExpectFail([
  "CREATE DATA lr_data TYPE HANDLE cl_abap_structdescr=>create( lt_comp ).",
], "CREATE DATA TYPE HANDLE, method call");

statementExpectFail([
  "CREATE DATA ref TYPE TABLE OF row INITIAL SIZE 5 INITIAL SIZE 5 WITH KEY foo.",
  "CREATE DATA ref TYPE TABLE OF row INITIAL SIZE 5 WITH KEY foo INITIAL SIZE 5.",
  "CREATE DATA ref TYPE TABLE OF row INITIAL SIZE size WITH KEY foo INITIAL SIZE size.",
  "CREATE DATA ref TYPE TABLE OF row WITH DEFAULT KEY INITIAL SIZE 5 WITH DEFAULT KEY.",
  "CREATE DATA ref TYPE TABLE OF row INITIAL SIZE WITH KEY foo.",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY foo INITIAL SIZE.",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY initial size.",
  "CREATE DATA ref TYPE TABLE OF row INITIAL SIZE 5 WITH.",
  "CREATE DATA ref TYPE TABLE OF row INITIAL SIZE 5 WITH KEY foo LENGTH 5.",
  "CREATE DATA ref TYPE TABLE OF row INITIAL SIZE 5 WITH HEADER LINE.",
  "CREATE DATA ref TYPE row INITIAL SIZE 5 WITH KEY foo.",
  "CREATE DATA ref LIKE LINE OF row INITIAL SIZE 5 WITH DEFAULT KEY.",
], "CREATE DATA, INITIAL SIZE and the key");

statementExpectFail([
  "CREATE DATA ref LIKE TABLE OF REF TO row.",
  "CREATE DATA ref LIKE STANDARD TABLE OF REF TO row.",
  "CREATE DATA ref LIKE SORTED TABLE OF REF TO row WITH UNIQUE KEY table_line.",
  "CREATE DATA ref LIKE HASHED TABLE OF REF TO (name) WITH UNIQUE KEY table_line.",
  "CREATE DATA ref TYPE STANDARD TABLE OF REF TO.",
  "CREATE DATA ref TYPE INDEX TABLE OF REF TO data.",
], "CREATE DATA, table of references");

statementExpectFail([
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc-.",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc -comp.",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc- comp.",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc-foo-comp.",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc->comp.",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc-comp(2).",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc-comp[].",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc-comp (name).",
  "CREATE DATA ref TYPE TABLE OF row WITH KEY struc-comp initial size.",
], "CREATE DATA, component of a substructure in the key");
