import {statementType, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release} from "../../../src/version";

const tests = [
  "FIELD-SYMBOLS <sdf$> TYPE ty_$.",
  "field-symbols <fs_*bar> type any.",
  "FIELD-SYMBOLS <foo>.",
  "FIELD-SYMBOLS <bar> STRUCTURE usr02 DEFAULT usr02.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT stru-comp.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru-comp DEFAULT stru-comp-sub.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT <foo>.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT <foo>-comp.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT ref->*.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT lcl=>attr.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT field+2(8).",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT 'ABCDEFGH'.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT 'ABCD' & 'EFGH'.",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT 'ABCDEFGH'(001).",
  "FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT text-001.",
  "FIELD-SYMBOLS <bar> STRUCTURE *usr02 DEFAULT *usr02.",
  "FIELD-SYMBOLS <bar> STRUCTURE <foo>-comp DEFAULT field.",
  "FIELD-SYMBOLS <bar> STRUCTURE ref->* DEFAULT field.",
  "FIELD-SYMBOLS <bar> STRUCTURE !stru DEFAULT !stru.",
  `FIELD-SYMBOLS <moo?>.`,
  `FIELD-SYMBOLS <?moo>.`,
  `FIELD-SYMBOLS <mo?o>.`,
];

statementType(tests, "FIELD-SYMBOL", Statements.FieldSymbol);

statementVersionOk([
  {abap: `FIELD-SYMBOLS <fs> TYPE ANY STRUCTURE.`, rel: Release.v916},
], "FIELD-SYMBOLS TYPE ANY STRUCTURE v916", Statements.FieldSymbol);

statementVersionFail([
  {abap: `FIELD-SYMBOLS <bar> STRUCTURE stru.`, rel: Release.v758},
  {abap: `FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT.`, rel: Release.v758},
  {abap: `FIELD-SYMBOLS <bar> DEFAULT stru.`, rel: Release.v758},
  {abap: `FIELD-SYMBOLS <bar> DEFAULT stru STRUCTURE stru.`, rel: Release.v758},
  {abap: `FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT stru DEFAULT stru.`, rel: Release.v758},
  {abap: `FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT field && field.`, rel: Release.v758},
  {abap: `FIELD-SYMBOLS <bar> STRUCTURE stru DEFAULT lcl=>method( ).`, rel: Release.v758},
  {abap: `FIELD-SYMBOLS <bar> STRUCTURE 'ABC' DEFAULT stru.`, rel: Release.v758},
], "FIELD-SYMBOLS STRUCTURE, not possible");
