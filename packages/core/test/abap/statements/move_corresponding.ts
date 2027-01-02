import {Release} from "../../../src/version";
import {statementExpectFail, statementType, statementVersion, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "MOVE-CORRESPONDING EXACT <res> TO ls_line.",
  "move-corresponding ls_usbapilink to lr_usbapilink_cd->*.",
  "MOVE-CORRESPONDING bar TO bar KEEPING TARGET LINES.",
  "MOVE-CORRESPONDING lt_foo[] TO lt_bar[].",
  "MOVE-CORRESPONDING sub TO st-('SUB').",
  "MOVE-CORRESPONDING sub TO st-(name).",
  "MOVE-CORRESPONDING EXACT sub TO dref->('SUB') EXPANDING NESTED TABLES.",
  "MOVE-CORRESPONDING sub TO <any>-('SUB') KEEPING TARGET LINES.",
  "MOVE-CORRESPONDING sub TO st-n-('SUB').",
  "MOVE-CORRESPONDING sub TO st-('N')-('SUB').",
  "MOVE-CORRESPONDING sub TO st-('R')->('R')->*.",
  "MOVE-CORRESPONDING sub TO st-('R')->*+1(2).",
  "MOVE-CORRESPONDING sub TO ref->*->('SUB').",
  "MOVE-CORRESPONDING sub TO ref->*->sub-('SUB').",
  "MOVE-CORRESPONDING sub TO lcl_foo=>st-('SUB').",
];

statementType(tests, "MOVE-CORRESPONDING", Statements.MoveCorresponding);

const versions = [
  {abap: "MOVE-CORRESPONDING gt_input TO gt_output EXPANDING NESTED TABLES KEEPING TARGET LINES.", rel: Release.v740sp05},
];

statementVersion(versions, "MOVE-CORRESPONDING", Statements.MoveCorresponding);

statementVersionFail([
  {abap: "MOVE-CORRESPONDING sub TO st-('SUB').", rel: Release.v756},
  {abap: "MOVE-CORRESPONDING sub TO dref->('SUB').", rel: Release.v755},
], "MOVE-CORRESPONDING");

statementExpectFail([
  "MOVE-CORRESPONDING sub TO st-( 'SUB' ).",
  "MOVE-CORRESPONDING sub TO st-('N')-sub.",
  "MOVE-CORRESPONDING sub TO st-('R')->sub.",
  "MOVE-CORRESPONDING sub TO st-('SUB')+1(2).",
  "MOVE-CORRESPONDING sub TO st-('T')[ 1 ].",
  "MOVE-CORRESPONDING sub TO st-('R')->*->*.",
  "MOVE-CORRESPONDING sub TO st-('R')->*-('SUB').",
  "MOVE-CORRESPONDING sub TO ref->*-('SUB').",
  "MOVE-CORRESPONDING sub TO ref->*-sub-('SUB').",
  "MOVE-CORRESPONDING sub TO tab[ 1 ]-('SUB').",
  "MOVE-CORRESPONDING sub TO CAST ty( dref )->('SUB').",
  "MOVE-CORRESPONDING sub TO lcl_foo=>('ST').",
], "MOVE-CORRESPONDING");
