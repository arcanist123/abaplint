import {seq, optPrio, starPrio, tok, altPrio, Expression} from "../combi";
import {WParenLeftW, WParenRightW, ParenRightW} from "../../1_lexer/tokens";
import {SQLCompare} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class SQLCond extends Expression {
  private readonly inCase: boolean;

  /** inCase: the condition of CASE, the right side of a comparison can be more than in WHERE, HAVING and ON */
  public constructor(inCase: boolean = false) {
    super();
    this.inCase = inCase;
  }

  public getRunnable(): IStatementRunnable {
    const operator = altPrio("AND", "OR");

    const paren = seq(tok(WParenLeftW),
                      this,
                      altPrio(tok(WParenRightW), tok(ParenRightW)));

    const cnd = seq(optPrio("NOT"), altPrio(new SQLCompare(this.inCase), paren));

    const ret = seq(cnd, starPrio(seq(operator, cnd)));

    return ret;
  }
}