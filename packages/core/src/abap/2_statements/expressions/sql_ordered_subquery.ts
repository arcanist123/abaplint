import {seq, Expression, altPrio, ver, AlsoIn} from "../combi";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {buildSelectCore} from "./_select_core";

/** a subquery with ORDER BY, which is only possible for a single query and not next to UNION, INTERSECT or EXCEPT */
export class SQLOrderedSubquery extends Expression {
  public getRunnable(): IStatementRunnable {
    const query = altPrio(SQLOrderedSubquery, seq("SELECT", buildSelectCore(false, true)));

    return ver(Release.v750, seq("(", query, ")"), {also: AlsoIn.OpenABAP});
  }
}
