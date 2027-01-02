import {Expression} from "../combi";
import {IStatementRunnable} from "../statement_runnable";
import {SQLField} from "./sql_field";

/** a calculation in parentheses inside of other parentheses, "( n + 1 )" in "( 2 * ( n + 1 ) )" */
export class SQLParenCalculation extends Expression {
  public getRunnable(): IStatementRunnable {
    return SQLField.buildCalculation().paren;
  }
}
