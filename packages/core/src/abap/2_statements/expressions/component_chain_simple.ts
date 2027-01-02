import {seq, starPrio, Expression, optPrio, altPrio} from "../combi";
import {ComponentName, ArrowOrDash, Dereference} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {staticLength, staticOffset} from "./_static_substring";

export class ComponentChainSimple extends Expression {
  public getRunnable(): IStatementRunnable {

    const chain = starPrio(altPrio(
      Dereference,
      seq(ArrowOrDash, ComponentName)));

    const ret = seq(ComponentName, chain, optPrio(staticOffset()), optPrio(staticLength()));

    return ret;
  }
}