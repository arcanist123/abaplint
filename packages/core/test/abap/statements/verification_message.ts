import {statementType, statementExpectFail, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  `VERIFICATION-MESSAGE point msg.`,
  `VERIFICATION-MESSAGE 'ABORT' 'error' PRIORITY 4.`,
  `VERIFICATION-MESSAGE point msg RESPONSIBLE sy-uname.`,
  `VERIFICATION-MESSAGE point msg MAIL template.`,
  `VERIFICATION-MESSAGE point msg OBJECT 'PROG' name.`,
  `VERIFICATION-MESSAGE point msg PRIORITY 4 RESPONSIBLE user MAIL template OBJECT type name.`,
  `VERIFICATION-MESSAGE point msg OBJECT type name MAIL template RESPONSIBLE user PRIORITY prio.`,
  `VERIFICATION-MESSAGE object mail OBJECT object mail MAIL mail.`,
];

statementType(tests, "VERFICATION-MESSAGE", Statements.VerificationMessage);

statementExpectFail([
  `VERIFICATION-MESSAGE point.`,
  `VERIFICATION-MESSAGE point msg PRIORITY.`,
  `VERIFICATION-MESSAGE point msg OBJECT type.`,
  `VERIFICATION-MESSAGE point msg PRIORITY 4 PRIORITY 4.`,
], "VERIFICATION-MESSAGE");

const versionsFail = [
  {abap: `VERIFICATION-MESSAGE point msg.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "VERIFICATION-MESSAGE");
