import {seq, optPrio, starPrio, tok, altPrio, Expression} from "../combi";
import {WParenLeftW, WParenRightW, ParenRightW} from "../../1_lexer/tokens";
import {SQLCompare, SQLCompareList} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class SQLCond extends Expression {
  public getRunnable(): IStatementRunnable {
    const operator = altPrio("AND", "OR");

    const paren = seq(tok(WParenLeftW),
                      SQLCond,
                      altPrio(tok(WParenRightW), tok(ParenRightW)));

    const cnd = seq(optPrio("NOT"), altPrio(SQLCompare, paren));

    // the last one, else everything in parentheses is parsed twice, "( f = 1 )"
    const condition = altPrio(cnd, seq(optPrio("NOT"), SQLCompareList));

    const ret = seq(condition, starPrio(seq(operator, condition)));

    return ret;
  }
}