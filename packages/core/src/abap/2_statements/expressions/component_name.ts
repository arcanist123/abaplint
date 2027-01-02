import {regex as reg, Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";

export class ComponentName extends Expression {
  private readonly atStart: boolean;

  /** atStart = at the start of a chain, the escape character "!" is possible there, but not behind a component selector */
  public constructor(atStart = false) {
    super();
    this.atStart = atStart;
  }

  public getRunnable(): IStatementRunnable {
    if (this.atStart) {
      return reg(/^!?[\/\w\d_%$\*\~]+$/);
    }
    return reg(/^[\/\w\d_%$\*\~]+$/);
  }
}