import {seq, optPrio, altPrio, tok, regex as reg, Expression} from "../combi";
import {Dash, ParenLeft, ParenRightW, ParenRight, Plus} from "../../1_lexer/tokens";
import {SimpleFieldChain2} from ".";
import {IStatementRunnable} from "../statement_runnable";

/** negative: a number can have a minus in front, "(-4)", only for the source of ASSIGN,
 * the target of WRITE TO and the name in SUBMIT */
export class FieldLength extends Expression {
  private readonly options: {negative?: boolean};

  public constructor(options: {negative?: boolean} = {}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {
    const number = reg(/^\d+$/);
    const normal = seq(optPrio(tok(Plus)),
                       altPrio(number, SimpleFieldChain2));
    const value = this.options.negative ? altPrio(seq(tok(Dash), number), normal) : normal;

    const length = seq(tok(ParenLeft),
                       optPrio(altPrio(value, "*")),
                       altPrio(tok(ParenRightW), tok(ParenRight)));

    return length;
  }
}