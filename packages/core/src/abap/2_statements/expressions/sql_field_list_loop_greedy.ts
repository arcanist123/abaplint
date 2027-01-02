import {seq, Expression, altPrio} from "../combi";
import {Dynamic, SQLField} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {buildCommaFields} from "./_sql_comma_fields";

// the SELECT list in a common table expression. WITH is always in the strict mode, so the commas are mandatory:
// if they were optional, "@sy-uname" could also be the two fields "@sy" and "-uname"
export class SQLFieldListLoopGreedy extends Expression {
  public getRunnable(): IStatementRunnable {
    return altPrio("*", Dynamic, seq(SQLField, buildCommaFields()));
  }
}
