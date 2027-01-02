import {seq, optPrio, altPrio, tok, regex as reg, Expression} from "../combi";
import {ParenLeft, ParenRightW, ParenRight, Plus} from "../../1_lexer/tokens";
import {SimpleFieldChain2} from ".";
import {IStatementRunnable} from "../statement_runnable";

/** dereference: a variable can be a dereferenced data reference, not where only a number or a constant is expected */
export class FieldLength extends Expression {
  private readonly options: {dereference: boolean};

  public constructor(options = {dereference: true}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {
    const normal = seq(optPrio(tok(Plus)),
                       altPrio(reg(/^\d+$/), new SimpleFieldChain2(this.options)));

    const length = seq(tok(ParenLeft),
                       optPrio(altPrio(normal, "*")),
                       altPrio(tok(ParenRightW), tok(ParenRight)));

    return length;
  }
}