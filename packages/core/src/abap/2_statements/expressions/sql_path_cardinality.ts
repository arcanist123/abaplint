import {altPrio, seq, regex as reg, tok, Expression} from "../combi";
import {WParenLeft, ParenRightW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

export class SQLPathCardinality extends Expression {
  public getRunnable(): IStatementRunnable {
    // no blanks inside of the parentheses, and only the numbers 1 and 2: "(1)", "(2)", "(*)"
    return seq(tok(WParenLeft), altPrio(reg(/^0*[12]$/), "*"), tok(ParenRightW));
  }
}
