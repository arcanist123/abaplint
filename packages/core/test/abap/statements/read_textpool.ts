import {statementExpectFail, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "READ TEXTPOOL lv_cp INTO lt_tpool LANGUAGE mv_language.",
  "READ TEXTPOOL lv_cp INTO lt_tpool.",
  "read textpool lv_cp language mv_lang into lt_tpool state 'A'.",
  "READ TEXTPOOL lv_cp INTO ref->('TEXTS') LANGUAGE mv_language.",
  "READ TEXTPOOL lv_cp INTO ref->(name).",
  "READ TEXTPOOL lv_cp INTO st-ref->('TEXTS').",
  "READ TEXTPOOL lv_cp INTO st-('REF')->('TEXTS').",
  "READ TEXTPOOL lv_cp INTO ref->('REF')->('TEXTS').",
  "READ TEXTPOOL lv_cp INTO ref->('A')-('REF')->('TEXTS').",
  "READ TEXTPOOL lv_cp INTO ref->*->('TEXTS').",
];
statementType(tests, "READ TEXTPOOL", Statements.ReadTextpool);

const versionsFail = [
  {abap: `READ TEXTPOOL lv_cp INTO lt_tpool LANGUAGE mv_language.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "READ TEXTPOOL");

statementExpectFail([
  "READ TEXTPOOL lv_cp INTO st-('TEXTS').",
  "READ TEXTPOOL lv_cp INTO <any>-('TEXTS') LANGUAGE mv_language.",
  "READ TEXTPOOL lv_cp INTO ref->('A')-('TEXTS').",
  "READ TEXTPOOL lv_cp INTO ref->('REF')->*.",
  "READ TEXTPOOL lv_cp INTO ref->*-('TEXTS').",
  "READ TEXTPOOL lv_cp INTO ref->('TEXTS')+1(2).",
], "READ TEXTPOOL");
