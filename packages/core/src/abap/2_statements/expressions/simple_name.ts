import {regex as reg, Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";

export class SimpleName extends Expression {
  private readonly escapable: boolean;

  /** escapable = the escape character "!" is possible in front of the name */
  public constructor(escapable = true) {
    super();
    this.escapable = escapable;
  }

  public getRunnable(): IStatementRunnable {
    return this.escapable ? reg(/^!?[\w$%]+$/) : reg(/^[\w$%]+$/);
  }
}