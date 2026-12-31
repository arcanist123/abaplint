import {seq, optPrio, altPrio, star, Expression} from "../combi";
import {FieldLength, TableExpression, ArrowOrDash, ComponentName, FieldOffset} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {TableBody} from "./table_body";

/** dereference: see FieldOffset */
export class ComponentChain extends Expression {
  private readonly options: {dereference: boolean};

  public constructor(options = {dereference: true}) {
    super();
    this.options = options;
  }

  public getRunnable(): IStatementRunnable {

    const chain = seq(ComponentName,
                      star(altPrio(seq(ArrowOrDash, altPrio("*", ComponentName)), TableExpression)));

    const ret = seq(chain, optPrio(TableBody), optPrio(new FieldOffset(this.options)), optPrio(new FieldLength(this.options)));

    return ret;
  }
}