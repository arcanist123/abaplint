import {seq, optPrio, altPrio, star, Expression} from "../combi";
import {FieldLength, TableExpression, ArrowOrDash, ComponentName, FieldOffset} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {TableBody} from "./table_body";

export class ComponentChain extends Expression {
  private readonly atStart: boolean;

  /** atStart = false when the chain follows a component selector, the escape character "!" is not possible there */
  public constructor(atStart = true) {
    super();
    this.atStart = atStart;
  }

  public getRunnable(): IStatementRunnable {

    const chain = seq(new ComponentName(this.atStart),
                      star(altPrio(seq(ArrowOrDash, altPrio("*", ComponentName)), TableExpression)));

    const ret = seq(chain, optPrio(TableBody), optPrio(FieldOffset), optPrio(FieldLength));

    return ret;
  }
}