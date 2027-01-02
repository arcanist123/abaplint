import {seq, optPrio, starPrio, tok, altPrio, Expression} from "../combi";
import {WParenLeftW, WParenRightW, ParenRightW} from "../../1_lexer/tokens";
import {SQLCompare} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class SQLCond extends Expression {
  private readonly inCase: boolean;
  private readonly inOn: boolean;

  /** inCase: the condition of CASE, the right side of a comparison can be more than in WHERE, HAVING and ON
   *  inOn: the condition of a join or an association, without path expressions */
  public constructor(inCase: boolean = false, inOn: boolean = false) {
    super();
    this.inCase = inCase;
    this.inOn = inOn;
  }

  public getRunnable(): IStatementRunnable {
    const operator = altPrio("AND", "OR");

    const paren = seq(tok(WParenLeftW),
                      this,
                      altPrio(tok(WParenRightW), tok(ParenRightW)));

    // a comparison can also start with a parenthesis, "( n + 1 ) * 2 > 5". It is tried last, else the operands in
    // "( abs( n ) > 5 )" are parsed twice
    const cnd = seq(optPrio("NOT"), altPrio(paren, new SQLCompare(this.inCase, this.inOn)));

    const ret = seq(cnd, starPrio(seq(operator, cnd)));

    return ret;
  }
}