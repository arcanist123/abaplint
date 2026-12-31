import {statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "ULINE.",
  "ULINE (92).",
  "ULINE /(80).",
  "ULINE /1(76).",
  "ULINE AT /.",
  "ULINE AT (c_line_size).",
  "ULINE AT /1(80) .",
  "ULINE AT 3(12).",
  "ULINE AT /(right).",
  "ULINE /10.",
  "ULINE AT /(10) NO-GAP.",
  "ULINE AT p_offset(131).",
  "ULINE AT column(length).",
  "ULINE AT num->*(5).",
  "ULINE (**).",
  "ULINE AT 5(**) NO-GAP.",
  "ULINE AT /ref->*-n(ref->*-n).",
];

statementType(tests, "ULINE", Statements.Uline);

const versionsFail = [
  {abap: `ULINE.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "ULINE");
