import {Expression, ver, seq, tok, altPrio, optPrio, starPrio, stopBefore1, AlsoIn} from "../combi";
import {SQLCompareOperator, SQLOperandList, SQLOrderedSubquery, SQLSetOpGroup} from ".";
import {Release} from "../../../version";
import {WParenLeftW, WParenRight, WParenRightW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

/** several operands on the left side: "( f, g ) IN ( ( 'A', 'B' ), ( 'C', 'D' ) )" and "( f, g ) IN ( SELECT f, g ... )",
 *  NOT is not possible in front of IN, and only equal and not equal in front of a subquery */
export class SQLCompareList extends Expression {
  public getRunnable(): IStatementRunnable {
    const subquery = altPrio(SQLSetOpGroup, SQLOrderedSubquery);
    const rows = seq(tok(WParenLeftW), SQLOperandList, starPrio(seq(",", SQLOperandList)), altPrio(tok(WParenRightW), tok(WParenRight)));

    const operator = seq(stopBefore1("<", ">", "<=", ">=", "GE", "GT", "LT", "LE", "><", "=>", "=<"), SQLCompareOperator);
    const compare = seq(operator, optPrio(altPrio("ALL", "ANY", "SOME")), subquery);

    const right = altPrio(seq("IN", rows),
                          ver(Release.v755, altPrio(seq("IN", subquery), compare), {also: AlsoIn.OpenABAP}));

    return ver(Release.v754, seq(SQLOperandList, right), {also: AlsoIn.OpenABAP});
  }
}
