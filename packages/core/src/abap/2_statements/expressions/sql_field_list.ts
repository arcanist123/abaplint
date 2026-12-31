import {seq, Expression, alt, starPrio, altPrio, stopBefore} from "../combi";
import {SQLField, Dynamic} from ".";
import {IStatementRunnable} from "../statement_runnable";
import {buildCommaFields} from "./_sql_comma_fields";

export class SQLFieldList extends Expression {
  public getRunnable(): IStatementRunnable {
    const old = starPrio(seq(stopBefore("UP", "TO"), SQLField));

    return altPrio("*",
                   Dynamic,
                   seq(SQLField, alt(buildCommaFields(), old)));
  }
}
