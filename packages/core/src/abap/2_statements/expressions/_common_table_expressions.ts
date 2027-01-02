import {altPrio, optPrio, seq, star, tok} from "../combi";
import {SelectCTE, SQLCTEAssociations, SQLCTEHierarchy, WithName} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {WParenLeftW, WParenRightW} from "../../1_lexer/tokens";

/** the list of common table expressions between WITH and the main query */
export function commonTableExpressions(): IStatementRunnable {
  const exposing = optPrio(seq("WITH", altPrio(new SQLCTEHierarchy(), SQLCTEAssociations)));
  const cte = seq(WithName, "AS", tok(WParenLeftW), SelectCTE, tok(WParenRightW), exposing);
  return seq(cte, star(seq(",", cte)));
}
