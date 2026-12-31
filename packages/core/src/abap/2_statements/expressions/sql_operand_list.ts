import {Expression, seq, tok, altPrio, plusPrio} from "../combi";
import {SQLOperand} from ".";
import {ParenLeftW, WParenLeftW, WParenRight, WParenRightW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

/** "( f, g )", at least two operands, a blank is needed inside of the parentheses */
export class SQLOperandList extends Expression {
  public getRunnable(): IStatementRunnable {
    return seq(altPrio(tok(WParenLeftW), tok(ParenLeftW)),
               SQLOperand, plusPrio(seq(",", SQLOperand)),
               altPrio(tok(WParenRightW), tok(WParenRight)));
  }
}
