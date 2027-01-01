import {seq, tok, altPrio, regex as reg, Expression, optPrio} from "../combi";
import {Dash, Plus} from "../../1_lexer/tokens";
import {SimpleFieldChain2} from ".";
import {IStatementRunnable} from "../statement_runnable";

/** negative: a number can have a minus in front, "+-4", only for the source of ASSIGN,
 * the target of WRITE TO and the name in SUBMIT */
export class FieldOffset extends Expression {
  private readonly options: {negative?: boolean};

  public constructor(options: {negative?: boolean} = {}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {
    const number = reg(/^\d+$/);
    const offset = seq(tok(Plus),
                       optPrio(altPrio(number, SimpleFieldChain2)));

    return this.options.negative ? altPrio(seq(tok(Plus), tok(Dash), number), offset) : offset;
  }
}