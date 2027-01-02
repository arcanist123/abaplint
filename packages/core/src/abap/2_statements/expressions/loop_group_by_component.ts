import {alt, seq, Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {ComponentName} from "./component_name";
import {ComponentCompareSingle} from "./component_compare_single";

export class LoopGroupByComponent extends Expression {
  public getRunnable(): IStatementRunnable {
    const groupSize = seq(new ComponentName(true), "=", "GROUP SIZE");
    const groupIndex = seq(new ComponentName(true), "=", "GROUP INDEX");
    const components = alt(ComponentCompareSingle, groupSize, groupIndex);
    return components;
  }
}