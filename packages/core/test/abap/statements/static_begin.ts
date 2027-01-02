import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "STATICS BEGIN OF foo.",
  "STATICS BEGIN OF foo OCCURS 0.",
  "STATICS BEGIN OF foo OCCURS const.",
  "STATICS BEGIN OF foo OCCURS !const.",
  "STATICS BEGIN OF foo OCCURS struc-const.",
  "STATICS BEGIN OF foo OCCURS lcl=>const.",
  "STATICS BEGIN OF foo OCCURS ref->const.",
  "STATICS BEGIN OF foo OCCURS '5'.",
  "STATICS BEGIN OF foo OCCURS '1' & '5'.",
];

statementType(tests, "STATIC BEGIN", Statements.StaticBegin);

statementExpectFail([
  "STATIC BEGIN OF foo.",
  "STATIC BEGIN OF foo OCCURS 0.",
  "STATICS BEGIN OF foo OCCURS const + 1.",
  "STATICS BEGIN OF foo OCCURS '5'(001).",
], "STATIC BEGIN");