import {seq, tok, altPrio, regex as reg, Expression, optPrio} from "../combi";
import {Plus} from "../../1_lexer/tokens";
import {SimpleFieldChain2} from ".";
import {IStatementRunnable} from "../statement_runnable";

/** dereference: a variable can be a dereferenced data reference, not where only a number or a constant is expected */
export class FieldOffset extends Expression {
  private readonly options: {dereference: boolean};

  public constructor(options = {dereference: true}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {
    const offset = seq(tok(Plus),
                       optPrio(altPrio(reg(/^\d+$/), new SimpleFieldChain2(this.options))));

    return offset;
  }
}