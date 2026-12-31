import {seq, Expression, altPrio, stopBefore1, stopBeforeTok, tok} from "../combi";
import {ParenLeft, ParenLeftW, WDash, WDashW, WPlusW} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {Integer} from "./integer";
import {SQLFieldName} from "./sql_field_name";
import {SQLFunction} from "./sql_function";
import {SQLSource} from "./sql_source";

export class SQLFieldAndValue extends Expression {
  public getRunnable(): IStatementRunnable {
    const op = altPrio(tok(WPlusW), tok(WDashW));
    const opt1 = seq(altPrio(Integer, SQLFieldName), op, SQLSource);
    // SQLFunction tries many names, so it is only used if the name is followed by a parenthesis,
    // with a blank in front of the parenthesis it is the next assignment, "n = a (dyn)"
    const simple = seq(altPrio(opt1, SQLSource), stopBefore1("-"), stopBeforeTok(ParenLeft, ParenLeftW));
    // the function is the last operand, no blank is needed between the minus and its name
    const optFunction = seq(SQLFieldName, altPrio(op, tok(WDash)), SQLFunction);
    const param = seq(SQLFieldName, "=", altPrio(simple, optFunction, SQLFunction));
    return param;
  }
}
