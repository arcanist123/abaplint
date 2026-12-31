import {seq, Expression, altPrio, optPrio, plusPrio, ver, AlsoIn} from "../combi";
import {SQLOptions, SQLPrivilegedAccess, SQLSetOp} from ".";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {buildSelectCore} from "./_select_core";
import {SQLOrderedSubquery} from "./sql_ordered_subquery";
import {SQLSetOpGroup} from "./sql_set_op_group";

/** the subquery of INSERT and MODIFY, without the outer parentheses, in the forms that are not possible for the statement SELECT:
 * it starts with a parenthesis, or UP TO and OFFSET follow ORDER BY. OPTIONS is for the subquery as a whole */
export class SQLDmlSubquery extends Expression {
  public getRunnable(): IStatementRunnable {
    const ordered = altPrio(SQLOrderedSubquery, seq("SELECT", buildSelectCore(false, true)));

    const operand = altPrio(SQLSetOpGroup, seq("SELECT", buildSelectCore(false, false)));
    const chain = seq(operand, optPrio(plusPrio(SQLSetOp)));

    const options = optPrio(altPrio(SQLOptions, ver(Release.v758, SQLPrivilegedAccess)));

    return ver(Release.v750, seq(altPrio(ordered, chain), options), {also: AlsoIn.OpenABAP});
  }
}
