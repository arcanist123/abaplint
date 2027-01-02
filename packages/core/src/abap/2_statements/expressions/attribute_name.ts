import {regex as reg, Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";

export class AttributeName extends Expression {
  private readonly escapable: boolean;

  /** escapable = the escape character "!" is possible in front of the name, but not behind a component selector */
  public constructor(escapable = false) {
    super();
    this.escapable = escapable;
  }

  public getRunnable(): IStatementRunnable {
    return this.escapable ? reg(/^!?(\/\w+\/)?(?!\*)[\w\d_\*\~%]+$/) : reg(/^(\/\w+\/)?(?!\*)[\w\d_\*\~%]+$/);
  }
}