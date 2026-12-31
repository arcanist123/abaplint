import {seq, ver, altPrio, tok, optPrio, starPrio, AlsoIn} from "../combi";
import {Constant, SQLAsName, SQLField, SQLFieldName} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {ParenLeftW, WParenRight, WParenRightW} from "../../1_lexer/tokens";

/** the fields of a SELECT list behind the first one, each with a comma in front of it, possibly none */
export function buildCommaFields(): IStatementRunnable {
  const as = seq("AS", SQLAsName);
  const commaParenField = seq(tok(ParenLeftW), altPrio(SQLFieldName, Constant),
                              altPrio(tok(WParenRightW), tok(WParenRight)), optPrio(as));
  // "a~f1,( a~f1 && a~f2 ) AS combined", the comma touches the parenthesis, rule ParserMissingSpace reports it
  const commaParenExpression = seq(tok(ParenLeftW), SQLField, tok(WParenRightW), optPrio(as));
  return ver(Release.v740sp05, starPrio(seq(",", altPrio(SQLField, commaParenField, commaParenExpression))), {also: AlsoIn.OpenABAP});
}
